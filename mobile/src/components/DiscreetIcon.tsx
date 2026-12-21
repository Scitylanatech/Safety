import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H2, P } from '@/components/ui';
import { useT } from '@/i18n';
import { uploadIcon } from '@/lib/api';
import { space } from '@/theme';

const KEY = 'safeng:discreet';
const CUSTOM_KEY = 'safeng:discreetIcon'; // {"id","name"}: your own photo as the icon

type Custom = { id: string; name: string };
type Mode = 'off' | 'plain' | 'photo';

const read = (): { mode: Mode; custom?: Custom } => {
  try {
    if (localStorage.getItem(KEY) !== '1') return { mode: 'off' };
    const custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null') as Custom | null;
    return custom?.id ? { mode: 'photo', custom } : { mode: 'plain' };
  } catch {
    return { mode: 'off' };
  }
};

/** Points the page at the chosen icon and name (or back to SafeNg's), ready for Add to Home Screen. Mirrors the script in public/index.html. */
function apply(mode: Mode, custom?: Custom) {
  try {
    if (mode === 'off') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, '1');
    if (mode === 'photo' && custom) localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
    else localStorage.removeItem(CUSTOM_KEY);
    const set = (sel: string, attr: 'href' | 'content', value: string) => document.querySelectorAll(sel).forEach((el) => el.setAttribute(attr, value));
    const [manifest, touch, icon, name] =
      mode === 'photo' && custom
        ? [`/icons/${custom.id}.webmanifest?name=${encodeURIComponent(custom.name)}`, `/icons/${custom.id}-180.png`, `/icons/${custom.id}-192.png`, custom.name]
        : mode === 'plain'
          ? ['/manifest-discreet.json', '/apple-touch-icon-discreet.png', '/icon-discreet-192.png', 'Quiz']
          : ['/manifest.json', '/apple-touch-icon.png', '/icon-192.png', 'SafeNg'];
    set('link[rel="manifest"]', 'href', manifest);
    set('link[rel="apple-touch-icon"]', 'href', touch);
    set('link[rel="icon"]', 'href', icon);
    set('meta[name="apple-mobile-web-app-title"]', 'content', name);
  } catch {}
}

/** Let the person pick a photo from the phone (web). */
const pickPhoto = () =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });

/** The icon as it would look on a home screen. */
function IconPreview({ uri, label }: { uri: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 4, width: 76 }}>
      <Image source={{ uri }} style={{ width: 60, height: 60, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' }} />
      <P muted style={{ fontSize: 12, textAlign: 'center' }}>{label}</P>
    </View>
  );
}

/**
 * Settings card: install the app under another name and icon so SafeNg is not obvious on the
 * home screen. Either the plain "Quiz" icon, or the person's own photo, e.g. a piece of their
 * wallpaper so the icon blends in. Web only (the installed web app takes its icon from the page).
 */
export function DiscreetIcon() {
  const t = useT();
  const [state, setState] = useState(read);
  const [name, setName] = useState(state.custom?.name ?? 'Quiz');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (Platform.OS !== 'web') return null;

  const choose = (mode: Mode, custom?: Custom) => {
    apply(mode, custom);
    setState({ mode, custom });
    setError(undefined);
  };

  const usePhoto = async () => {
    const file = await pickPhoto();
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      choose('photo', await uploadIcon(file, name.trim() || 'Quiz'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('discreet.photoFailed'));
    } finally {
      setBusy(false);
    }
  };

  const preview =
    state.mode === 'photo' && state.custom
      ? { uri: `/icons/${state.custom.id}-192.png`, label: state.custom.name }
      : state.mode === 'plain'
        ? { uri: '/apple-touch-icon-discreet.png', label: 'Quiz' }
        : { uri: '/apple-touch-icon.png', label: 'SafeNg' };

  return (
    <Card style={{ gap: space(2) }}>
      <H2>🙈 {t('discreet.title')}</H2>
      <View style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
        <IconPreview {...preview} />
        <P muted style={{ flex: 1 }}>{t('discreet.body')}</P>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        <Chip label={t('discreet.optOff')} selected={state.mode === 'off'} onPress={() => choose('off')} />
        <Chip label={t('discreet.optPlain')} selected={state.mode === 'plain'} onPress={() => choose('plain')} />
        <Chip label={t('discreet.optPhoto')} selected={state.mode === 'photo'} onPress={() => (state.custom ? choose('photo', state.custom) : setState({ mode: 'photo' }))} />
      </View>

      {state.mode === 'photo' ? (
        <View style={{ gap: space(2) }}>
          <P muted>{t('discreet.photoBody')}</P>
          <Banner tone="info">{t('discreet.wallpaperTip')}</Banner>
          <Field label={t('discreet.nameLabel')} value={name} onChangeText={setName} maxLength={20} hint={t('discreet.nameHint')} />
          <Button title={state.custom ? t('discreet.changePhoto') : t('discreet.choosePhoto')} onPress={usePhoto} loading={busy} />
          {state.custom && name.trim() && name.trim() !== state.custom.name ? (
            <Button title={t('discreet.saveName')} variant="secondary" onPress={() => choose('photo', { ...state.custom!, name: name.trim() })} />
          ) : null}
          {error ? <Banner tone="danger">{error}</Banner> : null}
        </View>
      ) : null}

      {state.mode === 'plain' || (state.mode === 'photo' && state.custom) ? <P muted>{t('discreet.reinstall')}</P> : null}
    </Card>
  );
}
