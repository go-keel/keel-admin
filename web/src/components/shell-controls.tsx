import {
  CheckIcon,
  GlobeIcon,
  LanguagesIcon,
  MoonIcon,
  PaletteIcon,
  SunIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useIsDark, useThemePreset } from '@/hooks/use-theme';
import { useTimeZone } from '@/hooks/use-timezone';
import { changeLocale, tDynamic } from '@/lib/i18n';
import {
  getLocale,
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '@/lib/locale';
import { setColorMode, setThemePreset } from '@/lib/theme';
import {
  formatTimeZoneOffset,
  listTimeZones,
  setTimeZone,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { shell, themePresets } from '@/shell';

const HEADER_CONTROL_CLASS =
  'size-8 rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground';

/**
 * Shell controls in the header. The tri-state is handled uniformly here: only `auto` renders; `hidden` and `fixed`
 * both render nothing, differing in how the value is resolved (see `shell.ts`). Time zone and language share one
 * dropdown; appearance presets use a popover so options can be previewed continuously; color mode uses a direct
 * one-click `ColorModeToggle` (also mounted on `/login` and `/403`).
 */
export function HeaderPopover({
  open: controlledOpen,
  onOpenChange: onControlledOpenChange,
  label,
  tooltip,
  icon,
  buttonClassName,
  contentClassName,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  label: string;
  tooltip?: string;
  icon: React.ReactNode;
  buttonClassName?: string;
  contentClassName?: string;
  children: React.ReactNode;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onControlledOpenChange?.(next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip open={!open && tipOpen} onOpenChange={setTipOpen}>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={label}
                  className={cn(HEADER_CONTROL_CLASS, buttonClassName)}
                />
              }
            />
          }
        >
          {icon}
        </TooltipTrigger>
        <TooltipContent>{tooltip ?? label}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className={contentClassName}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function ShellMenu({
  label,
  tooltip,
  icon,
  contentClassName,
  children,
}: {
  label: string;
  tooltip?: string;
  icon: React.ReactNode;
  contentClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip open={!open && tipOpen} onOpenChange={setTipOpen}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={label}
                  className={HEADER_CONTROL_CLASS}
                />
              }
            />
          }
        >
          {icon}
        </TooltipTrigger>
        <TooltipContent>{tooltip ?? label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className={contentClassName}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One single-choice section inside a dropdown. */
function RadioSection({
  label,
  value,
  onValueChange,
  children,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    // The label must be inside RadioGroup: Base UI's GroupLabel reads aria-labelledby from the group context and throws
    // outright when placed outside it.
    <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
      <DropdownMenuLabel className="px-2 py-1 font-medium text-[11px] text-muted-foreground">
        {label}
      </DropdownMenuLabel>
      {children}
    </DropdownMenuRadioGroup>
  );
}

function TimeZoneSection() {
  const { t } = useTranslation();
  const current = useTimeZone();
  return (
    <RadioSection
      label={t('timezone.label')}
      value={current}
      onValueChange={setTimeZone}
    >
      {listTimeZones().map((zone) => (
        <DropdownMenuRadioItem
          key={zone.id}
          value={zone.id}
          className="rounded-md py-1.5 pr-8 pl-2"
        >
          <span className="mr-3">
            {tDynamic(zone.labelKey, zone.fallbackLabel)}
          </span>
          <span className="ml-auto font-mono text-muted-foreground text-xs tabular-nums">
            {formatTimeZoneOffset(zone.id)}
          </span>
        </DropdownMenuRadioItem>
      ))}
    </RadioSection>
  );
}

function LocaleSection() {
  const { t } = useTranslation();
  return (
    <RadioSection
      label={t('locale.label')}
      value={getLocale()}
      onValueChange={(value) => {
        void changeLocale(value as SupportedLocale);
      }}
    >
      {SUPPORTED_LOCALES.map((locale) => (
        <DropdownMenuRadioItem
          key={locale}
          value={locale}
          className="rounded-md py-1.5 pr-8 pl-2"
        >
          {LOCALE_LABELS[locale]}
        </DropdownMenuRadioItem>
      ))}
    </RadioSection>
  );
}

/** Header time zone and language: two sections in one dropdown, each axis deciding whether its own section shows. */
export function RegionMenu() {
  const { t } = useTranslation();
  const currentZone = useTimeZone();
  const currentLocale = getLocale();
  const zone = shell.timeZone.state === 'auto';
  const locale = shell.locale.state === 'auto';
  if (!zone && !locale) return null;

  const label = t('region.label');
  const contextParts: string[] = [];
  if (zone) contextParts.push(formatTimeZoneOffset(currentZone));
  if (locale) contextParts.push(LOCALE_LABELS[currentLocale]);
  const tooltip =
    contextParts.length > 0 ? `${label} · ${contextParts.join(' · ')}` : label;

  return (
    <ShellMenu
      label={label}
      tooltip={tooltip}
      icon={<GlobeIcon className="size-4" />}
      contentClassName="min-w-52 p-1.5"
    >
      {zone ? <TimeZoneSection /> : null}
      {zone && locale ? <DropdownMenuSeparator /> : null}
      {locale ? <LocaleSection /> : null}
    </ShellMenu>
  );
}

/** Header theme preset popover: stays open on selection so presets can be compared continuously. */
export function ThemePresetMenu() {
  const { t } = useTranslation();
  const preset = useThemePreset();
  if (shell.themePreset.state !== 'auto') return null;

  const label = t('preset.label');
  const presetLabel = themePresets.find((item) => item.id === preset)?.label;
  const tooltip = presetLabel ? `${label} · ${presetLabel}` : label;

  return (
    <HeaderPopover
      label={label}
      tooltip={tooltip}
      icon={<PaletteIcon className="size-4" />}
      contentClassName="w-52 p-2.5"
    >
      <div className="flex flex-col gap-1.5">
        <span className="px-1 font-medium text-muted-foreground text-xs">
          {label}
        </span>
        <div className="flex flex-col gap-1">
          {themePresets.map((item) => {
            const active = preset === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={active}
                onClick={() => setThemePreset(item.id)}
                className={cn(
                  'h-8 justify-start gap-2 rounded-md px-2 text-xs',
                  active
                    ? 'bg-accent font-medium text-foreground hover:bg-accent'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {item.swatch ? (
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-full ring-1 ring-foreground/15"
                    style={{ backgroundColor: item.swatch }}
                  />
                ) : null}
                <span className="truncate">{item.label}</span>
                {active ? (
                  <CheckIcon className="ml-auto size-3.5 shrink-0 text-foreground" />
                ) : null}
              </Button>
            );
          })}
        </div>
      </div>
    </HeaderPopover>
  );
}

/**
 * One-click color mode toggle used in `AppHeader`, `/login`, and `/403`: switches directly between light and dark.
 * The icon shows the current resolved mode; the tooltip says what clicking does.
 *
 * Until chosen it still follows the system (`resolveColorMode` falls back to `system`), and the button shows the mode
 * the system resolves to; the first click fixes it and it no longer follows.
 */
export function ColorModeToggle() {
  const { t } = useTranslation();
  const dark = useIsDark();
  if (shell.colorMode.state !== 'auto') return null;
  const label = t(dark ? 'mode.toLight' : 'mode.toDark');

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            className={HEADER_CONTROL_CLASS}
            onClick={() => setColorMode(dark ? 'light' : 'dark')}
          />
        }
      >
        {dark ? (
          <MoonIcon className="size-4" />
        ) : (
          <SunIcon className="size-4" />
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Language dropdown on the login page: there is no time zone there, so it stands alone. */
export function LocaleMenu() {
  const { t } = useTranslation();
  if (shell.locale.state !== 'auto') return null;
  return (
    <ShellMenu
      label={t('locale.label')}
      icon={<LanguagesIcon />}
      contentClassName="min-w-44 p-1.5"
    >
      <LocaleSection />
    </ShellMenu>
  );
}
