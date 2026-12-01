#!/bin/sh
# Rename after forking: replace this repository's module path with the target module name everywhere, optionally
# renaming the entry directory and the binary too.
#
#   make rename MODULE=example.com/demo [API_DOMAIN=demo]
#   make rename MODULE=example.com/demo CMD=demo-admin   # also renames cmd/admin and bin/admin
#
# It also renames the business proto package segment under admin_api/: the directory `admin_api/admin_app/`, `package
# api.admin_app.v1`, and the imports and doc paths that reference them. The kernel's contracts in `admin_api/keel_admin/`
# keep their package in every repository and are never renamed. The segment goes into full gRPC method
# names and OpenAPI type names (including the frontend types generated from openapi.yaml) and is the service's public
# name: keep the template name and, once clients call it, it can no longer change. It defaults to the last segment of
# the module path (lowercased, `-` `.` `~` `+` turned into `_`; when the last segment is a Go `/vN` version suffix,
# the one before it); set API_DOMAIN when no valid name can be derived or you want another one.
#
# Why a script instead of a list of sed commands in the docs:
#
#   - `find . -name "*.go" -exec sed` also hits `*.pb.go`. **Never sed `.pb.go`** (see the AGENTS.md rule on not
#     hand-editing generated artifacts): rawDesc is a length-prefixed string literal; changing a module path inside
#     it raises no error and only blows up at runtime with `slice bounds out of range`. Generated artifacts are
#     outside the replacement scope; `make all` regenerates and overwrites them.
#   - A hand-written sed misses `option go_package` in `.proto`, so the next `make proto` after the rename brings
#     the old module name back.
#   - `github.com/go-keel/keel` is the framework dependency and must stay as is. This script replaces only this
#     repository's own module path (longer than the framework path, with a right boundary), so it is never hit.
#
# Idempotent: places already carrying the target name are left alone; a second run changes nothing.
set -eu

cd "$(dirname "$0")/.."

# The template repository's own module path. The rename runs once, when a repository is created from the template
# (go.mod still names the template); following upstream later goes through `make sync-upstream`, which writes upstream's
# files already carrying this repository's names. Change this line (and the TEMPLATE_ lines below) only in a
# repository that is itself forked, to its own values once its rename is done, so its forks can rename.
TEMPLATE_MODULE=github.com/go-keel/keel-admin

# The template repository's entry directory name (`cmd/<it>`, binary `bin/<it>`): what the one rename replaces.
TEMPLATE_CMD=admin

# The template's business package segment (`admin_api/<it>/`), what the rename turns into this repository's own, and the
# kernel's, which no rename touches.
TEMPLATE_DOMAIN=admin_app
KERNEL_DOMAIN=keel_admin

new=${MODULE:-}
newcmd=${CMD:-}
if [ -z "$new" ]; then
	echo "usage: make rename MODULE=example.com/demo" >&2
	exit 1
fi
# This script rewrites imports across the repository; finding an invalid path only at go list is too late, as by
# then go.mod and dozens of files are already mangled and only a git rollback helps. So validate first.
#
# Let Go judge validity instead of hand-written case branches: `.` / `..` in segments, trailing dots, double
# slashes, illegal characters, case escaping... the rules live in golang.org/x/mod, and copying them always misses
# one. Try the edit on a temporary go.mod: on failure go mod edit writes nothing, and its error is more specific
# than a home-made one (it names the segment and the character).
if command -v go >/dev/null 2>&1; then
	probe=$(mktemp -d)
	printf 'module m\n' >"${probe}/go.mod"
	err=$(go mod edit -module="$new" "${probe}/go.mod" 2>&1) || {
		rm -rf "${probe}"
		echo "rename: ${err#go: invalid -module: }" >&2
		exit 1
	}
	rm -rf "${probe}"
else
	echo "rename: go not found, skipping module path validation" >&2
fi

# This is a convention of this repository, not a Go rule (Go allows single-segment module names): a derived repo
# needs a real, fetchable path.
case "$new" in
*/*) ;;
*)
	echo "rename: the module name needs a path (such as example.com/demo), got '${new}'" >&2
	exit 1
	;;
esac
# Restrict the character set to Go module paths. This is not pedantry: `$new` goes straight into the sed
# replacement, where `&` means "the whole match", `\` a back-reference and `|` clashes with the delimiter; all three
# silently write wrong content instead of failing. Go module paths forbid them anyway, and rejecting them at the
# entry is more reliable than escaping later.
case "$new" in
*[!A-Za-z0-9._~/+-]*)
	echo "rename: the module name contains illegal characters (Go module paths allow only letters, digits and - . _ ~ / +)" >&2
	exit 1
	;;
esac

# CMD is a directory name, not a path: a `/` would send both mv and the replacement string elsewhere.
case "$newcmd" in
'') ;;
*[!A-Za-z0-9._-]*)
	echo "rename: CMD is the entry directory name and allows only letters, digits and - . _ (got '${newcmd}')" >&2
	exit 1
	;;
esac

current=$(sed -n 's/^module //p' go.mod | head -1)
if [ -z "$current" ]; then
	echo "rename: go.mod has no module line" >&2
	exit 1
fi
if [ "$current" != "$TEMPLATE_MODULE" ] && [ "$current" != "$new" ]; then
	echo "rename: this repository is already ${current}; the rename runs once, when a repository is created from the template. To follow upstream, run make sync-upstream (docs/upgrading-protocol.md)" >&2
	exit 1
fi

# Module path → package segment under admin_api/. Rules in the header comment.
domain_of() {
	seg=${1##*/}
	if printf '%s' "$seg" | grep -qE '^v[0-9]+$'; then
		rest=${1%/*}
		seg=${rest##*/}
	fi
	printf '%s' "$seg" | sed 'y/ABCDEFGHIJKLMNOPQRSTUVWXYZ.~+-/abcdefghijklmnopqrstuvwxyz____/'
}

new_domain=${API_DOMAIN:-$(domain_of "$new")}
# It is both a segment of the proto package name and a directory in Go import paths; package names are all
# lowercase by buf convention. Also rejected before touching any file: it goes into the sed replacement too.
case "$new_domain" in
'' | [!a-z]* | *[!a-z0-9_]*)
	if [ -n "${API_DOMAIN:-}" ]; then
		echo "rename: API_DOMAIN '${new_domain}' is invalid (must start with a lowercase letter and contain only lowercase letters, digits and _)" >&2
	else
		echo "rename: the proto package segment '${new_domain}' derived from ${new} is invalid; set it with API_DOMAIN=xxx (must start with a lowercase letter and contain only lowercase letters, digits and _)" >&2
	fi
	exit 1
	;;
esac
if [ "$new_domain" = "$KERNEL_DOMAIN" ]; then
	echo "rename: the proto package segment '${new_domain}' is the kernel's (admin_api/${KERNEL_DOMAIN}/); set another one with API_DOMAIN=xxx" >&2
	exit 1
fi

# Old package segment to rename: the template's business one. The target must not exist yet: merging two proto packages
# is not a decision for a rename script, so fail before touching files.
old_domain=$TEMPLATE_DOMAIN
move_from=
if [ "$old_domain" != "$new_domain" ] && [ -d "admin_api/$old_domain" ]; then
	move_from=$old_domain
fi
if [ -n "$move_from" ] && [ -e "admin_api/$new_domain" ]; then
	echo "rename: admin_api/${new_domain} already exists; cannot rename admin_api/${move_from} to it" >&2
	exit 1
fi

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

# Escape sed BRE metacharacters (the `.` in module paths). The delimiter is `|`, which module paths never contain.
escape() { printf '%s' "$1" | sed 's/[.[\*^$]/\\&/g'; }

# Replacement scope: non-generated `.go`, `.proto`, `.md`, the frontend's hand-written `.ts` / `.tsx`, `.mjs` under
# `scripts/` and the table scripts `.sql` (the last few carry only the package segment), plus the module line of
# go.mod.
# Excludes `.git` / `node_modules` / `dist` / `bin`, every `*.pb.go` and `web/src/generated/` (generated artifacts,
# regenerated by `make all`).
# `docs/adr/` is **deliberately out of scope** too: ADRs carried from upstream are verbatim copies of upstream (see
# ADR layout-0004), guarded by `make check-sync`; replacing names in them would make the next check-sync report
# them as inconsistent.
# Shell scripts under `scripts/` are **deliberately out of scope**: `check-doc-links.sh` is a shared script kept
# verbatim across repositories, and the module name in it is a constant it decides by (a renamed derived repo falls
# into the "no ADR prefix check" tier); replacing it would break both the verbatim check and that deliberate
# behaviour.
list_files() {
	find . \
		\( -name .git -o -name node_modules -o -name dist -o -name bin \
		   -o -path ./docs/adr -o -path ./web/src/generated \) -prune -o \
		-type f \( \( -name '*.go' ! -name '*.pb.go' \) -o -name '*.proto' -o -name '*.md' \
		-o -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' -o -name '*.sql' \) -print
}

# Right boundary: a module path followed by [A-Za-z0-9_-] is another, longer module name and is left alone; only
# one followed by `/` (a subpackage), punctuation or end of line is replaced.
replace_all() {
	old=$1
	if [ "$old" = "$new" ]; then
		return 0
	fi
	old_re=$(escape "$old")
	expr="s|${old_re}\\([^A-Za-z0-9_-]\\)|${new}\\1|g;s|${old_re}\$|${new}|g"

	sed "s|^module ${old_re}\$|module ${new}|" go.mod >"$tmp"
	if ! cmp -s "$tmp" go.mod; then
		cat "$tmp" >go.mod
		echo "  go.mod"
	fi

	list_files | while IFS= read -r f; do
		grep -q "$old_re" "$f" || continue
		sed "$expr" "$f" >"$tmp"
		if ! cmp -s "$tmp" "$f"; then
			cat "$tmp" >"$f"
			echo "  ${f#./}"
		fi
	done
}

# The package segment has only lowercase letters, digits and _, so it needs no escaping in a regex. The left
# boundary protects longer names (such as openapi/…); the pattern's own `/` `.` give the right boundary.
replace_domain() {
	od=$1
	if [ "$od" = "$new_domain" ]; then
		return 0
	fi
	expr="s|^admin_api/${od}/|admin_api/${new_domain}/|;s|\\([^A-Za-z0-9_-]\\)admin_api/${od}/|\\1admin_api/${new_domain}/|g"
	expr="${expr};s|^api\\.${od}\\.|api.${new_domain}.|;s|\\([^A-Za-z0-9_]\\)api\\.${od}\\.|\\1api.${new_domain}.|g"
	expr="${expr};s|import \"${od}/|import \"${new_domain}/|g"

	list_files | while IFS= read -r f; do
		grep -q "$od" "$f" || continue
		sed "$expr" "$f" >"$tmp"
		if ! cmp -s "$tmp" "$f"; then
			cat "$tmp" >"$f"
			echo "  ${f#./}"
		fi
	done
}

# Entry directory name and binary name: after forking they almost always change with the module name (`cmd/admin` →
# `cmd/demo-admin`, likewise `bin/admin`), but they are plain path strings without the module path, out of reach of
# the replacements above. Missing them raises no error; the paths in the docs just point at a directory this repo
# does not have, while AGENTS.md tells the agent to read the matching guide before acting. Without CMD this tier is
# skipped entirely.
#
# The scope is wider than the module path's: `cmd/<name>` also appears in the Makefile, i18n entries and code
# comments. It excludes the cross-repo verbatim `check-*.sh` and `docs/adr/` (same reason as in replace_all), and
# this script itself (TEMPLATE_CMD is a source string and must not rewrite itself).
list_cmd_files() {
	find . \
		\( -name .git -o -name node_modules -o -name dist -o -name bin \
		   -o -path ./docs/adr \) -prune -o \
		-type f \( \( -name '*.go' ! -name '*.pb.go' \) -o -name '*.md' -o -name '*.toml' \
		-o -name '*.yaml' -o -name '*.yml' -o -name 'Makefile' -o -name 'Dockerfile*' \
		-o \( -name '*.sh' ! -name 'check-*.sh' ! -name 'rename.sh' \) \) -print
}

# Right boundary as in replace_all: the `cmd/admin` in `cmd/administrator` is not the same name.
replace_cmd() {
	old=$1
	if [ -z "$old" ] || [ "$old" = "$newcmd" ]; then
		return 0
	fi
	old_re=$(escape "$old")
	expr=""
	for pre in cmd bin; do
		expr="${expr}s|${pre}/${old_re}\\([^A-Za-z0-9_-]\\)|${pre}/${newcmd}\\1|g;s|${pre}/${old_re}\$|${pre}/${newcmd}|g;"
	done

	if [ -d "cmd/$old" ] && [ ! -e "cmd/$newcmd" ]; then
		mv "cmd/$old" "cmd/$newcmd"
		echo "  cmd/${newcmd}/ (was cmd/${old}/)"
	fi

	# The binary with the old name: `go build -o` writes only the new name and `bin/` is in .gitignore, so
	# `bin/<old name>` is neither overwritten nor cleaned by git and still runs; starting it by mistake is completely
	# silent. This is the only place in the whole flow that knows the old name. Not printed: the output below is the
	# input of gofmt and the test of "a second run changes nothing".
	rm -f "bin/$old"

	list_cmd_files | while IFS= read -r f; do
		grep -q -e "cmd/${old_re}" -e "bin/${old_re}" "$f" || continue
		sed "$expr" "$f" >"$tmp"
		if ! cmp -s "$tmp" "$f"; then
			cat "$tmp" >"$f"
			echo "  ${f#./}"
		fi
	done
}

# The entry rename must come before the module replacement: it moves `cmd/<old name>`, and the final gofmt uses the
# paths printed below; in the reverse order those paths would no longer exist when gofmt runs.
changed=$(
	if [ -n "$newcmd" ]; then
		replace_cmd "$TEMPLATE_CMD"
	fi
	# Move the directory first, so the changed files listed below carry the renamed path
	if [ -n "$move_from" ]; then
		mv "admin_api/$move_from" "admin_api/$new_domain"
		echo "  admin_api/${move_from}/ → admin_api/${new_domain}/"
	fi
	replace_all "$current"
	replace_domain "$old_domain"
)
# A file may be changed by the entry name, module path and package segment passes; list it once
changed=$(printf '%s\n' "$changed" | awk 'NF && !seen[$0]++')

if [ -z "$changed" ]; then
	echo "rename: module name ${new} and proto package segment ${new_domain} already in place, nothing changed"
	exit 0
fi

if [ -n "$newcmd" ]; then
	echo "rename: → ${new} (admin_api/ package segment ${new_domain}, entry cmd/${newcmd})"
else
	echo "rename: → ${new} (admin_api/ package segment ${new_domain})"
fi
printf '%s\n' "$changed"

# Replacing names of different length breaks the alignment and order of import groups, so reformat afterwards;
# otherwise the derived repo's first commit carries entry files that are not gofmt-clean. gofmt ships with Go, which
# this repository requires anyway; if it is really missing, print a hint instead of failing the rename.
if command -v gofmt >/dev/null 2>&1; then
	# No IFS=: each line of $changed has a two-space indent, which default word splitting strips
	printf '%s\n' "$changed" | while read -r f; do
		case "$f" in *.go) gofmt -w "$f" ;; esac
	done
else
	echo "rename: gofmt not found; run go fmt ./... yourself afterwards"
fi

# Likewise for the frontend: names getting longer or shorter push type declarations past Biome's line width, and
# `pnpm lint` fails at once. Biome is a dependency in web/; without a pnpm install, print a hint instead of failing
# the rename.
web_changed=$(printf '%s\n' "$changed" | sed -n 's|^ *web/\(.*\.tsx\{0,1\}\)$|\1|p')
if [ -n "$web_changed" ]; then
	if [ -x web/node_modules/.bin/biome ]; then
		# shellcheck disable=SC2086 # paths contain no spaces (web/src file name convention), so word splitting is fine
		(cd web && node_modules/.bin/biome format --write $web_changed >/dev/null)
	else
		echo "rename: web/ has no pnpm install yet; after installing, run (cd web && pnpm exec biome format --write src)"
	fi
fi

cat <<EOF

Next:

  make init-hooks            # install the commit hooks (git hooks do not travel with a clone)
  make all                   # regenerate: \`*.pb.go\`, openapi.yaml and web/src/generated/ still carry the old name; this script does not touch them

A few things the script cannot do (switch the lint tier, change the template identity in config, delete the
examples): follow "Fork into your own repo" in the README. The checklist lives only there and is not repeated here.
EOF
