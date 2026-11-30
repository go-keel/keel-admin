package biz

import "github.com/go-keel/keel-admin/internal/core/perm"

// Domains declares the business domains, the first level of the permission tree, each once. A module declares only
// its own feature-module group ({Domain, Module}) and never the domain, so deleting one module cannot leave another
// module of the same domain without its domain group. The display name's i18n key derives from the slug
// (perm.Group.NameKey); entries go in internal/i18n/app.*.toml.
var Domains = []perm.Group{
	{Domain: "ops", Sort: 10}, // Example: delete after forking
}
