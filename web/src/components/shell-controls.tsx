import {
  Columns2Icon,
  GlobeIcon,
  LanguagesIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  PanelLeftIcon,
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';
import { useNavMode } from '@/hooks/use-nav-mode';
import { useColorMode, useIsDark, useThemePreset } from '@/hooks/use-theme';
import { useTimeZone } from '@/hooks/use-timezone';
import { changeLocale, tDynamic } from '@/lib/i18n';
import {
  getLocale,
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '@/lib/locale';
import { type NavMode, setNavMode } from '@/lib/sidebar';
import { type ColorMode, setColorMode, setThemePreset } from '@/lib/theme';
import {
  formatTimeZoneOffset,
  listTimeZones,
  setTimeZone,
} from '@/lib/timezone';
import { shell, themePresets } from '@/shell';

const HEADER_CONTROL_CLASS =
  'size-8 rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground';

/**
 * Shell controls in the header. The tri-state is handled uniformly here: only auto renders; hidden and fixed both
 * render nothing, and they differ in how the value is resolved (see shell.ts). Time zone and language share one
 * dropdown; color mode, appearance preset, and desktop navigation layout share one Appearance dropdown (with
 * `ColorModeToggle` retained as a standalone toggle for `/login` and `/403`).
 */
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

function ColorModeSection() {
  const { t } = useTranslation();
  const mode = useColorMode();
  return (
    <RadioSection
      label={t('mode.label')}
      value={mode}
      onValueChange={(value) => setColorMode(value as ColorMode)}
    >
      <DropdownMenuRadioItem
        value="system"
        className="rounded-md py-1.5 pr-8 pl-2"
      >
        <MonitorIcon className="size-3.5 text-muted-foreground" />
        <span>{t('mode.system')}</span>
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem
        value="light"
        className="rounded-md py-1.5 pr-8 pl-2"
      >
        <SunIcon className="size-3.5 text-muted-foreground" />
        <span>{t('mode.light')}</span>
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem
        value="dark"
        className="rounded-md py-1.5 pr-8 pl-2"
      >
        <MoonIcon className="size-3.5 text-muted-foreground" />
        <span>{t('mode.dark')}</span>
      </DropdownMenuRadioItem>
    </RadioSection>
  );
}

function ThemePresetSection() {
  const { t } = useTranslation();
  const preset = useThemePreset();
  return (
    <RadioSection
      label={t('preset.label')}
      value={preset}
      onValueChange={setThemePreset}
    >
      {themePresets.map((item) => (
        <DropdownMenuRadioItem
          key={item.id}
          value={item.id}
          className="rounded-md py-1.5 pr-8 pl-2"
        >
          {item.swatch ? (
            <span
              aria-hidden="true"
              className="grid size-3.5 shrink-0 grid-cols-[5px_1fr] overflow-hidden rounded-[3px] ring-1 ring-border"
            >
              <span style={{ backgroundColor: item.swatch[0] }} />
              <span
                className="flex items-center justify-center"
                style={{ backgroundColor: item.swatch[2] }}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: item.swatch[1] }}
                />
              </span>
            </span>
          ) : null}
          <span>{item.label}</span>
        </DropdownMenuRadioItem>
      ))}
    </RadioSection>
  );
}

function NavModeSection() {
  const { t } = useTranslation();
  const navMode = useNavMode();
  return (
    <RadioSection
      label={t('navMode.label')}
      value={navMode}
      onValueChange={(value) => setNavMode(value as NavMode)}
    >
      <DropdownMenuRadioItem
        value="single"
        className="rounded-md py-1.5 pr-8 pl-2"
      >
        <PanelLeftIcon className="size-3.5 text-muted-foreground" />
        <span>{t('navMode.single')}</span>
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem
        value="dual"
        className="rounded-md py-1.5 pr-8 pl-2"
      >
        <Columns2Icon className="size-3.5 text-muted-foreground" />
        <span>{t('navMode.dual')}</span>
      </DropdownMenuRadioItem>
    </RadioSection>
  );
}

/** Header appearance menu: color mode, theme presets, and desktop navigation layout (hidden below md where mobile
 * uses a unified drawer). */
export function AppearanceMenu() {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const preset = useThemePreset();
  const showColorMode = shell.colorMode.state === 'auto';
  const showPreset = shell.themePreset.state === 'auto';
  const showNavMode = shell.navMode.state === 'auto' && !isMobile;
  const count =
    Number(showColorMode) + Number(showPreset) + Number(showNavMode);
  if (count === 0) return null;

  const label =
    count > 1
      ? t('appearance.label')
      : showColorMode
        ? t('mode.label')
        : showPreset
          ? t('preset.label')
          : t('navMode.label');
  const presetLabel = showPreset
    ? themePresets.find((item) => item.id === preset)?.label
    : undefined;
  const tooltip = presetLabel ? `${label} · ${presetLabel}` : label;

  return (
    <ShellMenu
      label={label}
      tooltip={tooltip}
      icon={<PaletteIcon className="size-4" />}
      contentClassName="min-w-48 p-1.5"
    >
      {showColorMode ? <ColorModeSection /> : null}
      {showColorMode && (showPreset || showNavMode) ? (
        <DropdownMenuSeparator />
      ) : null}
      {showPreset ? <ThemePresetSection /> : null}
      {showPreset && showNavMode ? <DropdownMenuSeparator /> : null}
      {showNavMode ? <NavModeSection /> : null}
    </ShellMenu>
  );
}

/**
 * Standalone color mode toggle for `/login` and `/403`: one button that switches to the other mode. The icon shows
 * the current mode; the tooltip says what clicking does.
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
            onClick={() => setColorMode(dark ? 'light' : 'dark')}
          />
        }
      >
        {dark ? <MoonIcon /> : <SunIcon />}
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
