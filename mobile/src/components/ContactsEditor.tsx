import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { deviceRegion, useT } from '@/i18n';
import { DEFAULT_COUNTRY, normalizePhone } from '@/lib/countries';
import type { Contact } from '@/lib/types';
import { uid } from '@/lib/util';
import { MAX_CONTACTS, MIN_CONTACTS, useApp } from '@/state/AppStore';
import { usePlan } from '@/lib/plan';
import { router } from 'expo-router';
import { colors, space } from '@/theme';
import { CountryPicker } from './CountryPicker';
import { Button, Card, Field, P } from './ui';

const isEmail = (e: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e);

/** Add / remove SOS contacts. Enforces 3 required, up to 5. */
export function ContactsEditor({ contacts, onChange }: { contacts: Contact[]; onChange: (c: Contact[]) => void }) {
  const t = useT();
  const { profile } = useApp();
  const { maxContacts } = usePlan();
  const max = Math.min(MAX_CONTACTS, maxContacts);
  // Contacts usually live in the same country as you, but can be anywhere: the code is per contact.
  const [country, setCountry] = useState(profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [emailError, setEmailError] = useState<string>();
  // Adding an email to a contact that's already saved.
  const [editing, setEditing] = useState<string>();
  const [editEmail, setEditEmail] = useState('');
  const [editError, setEditError] = useState<string>();

  const saveEmail = (id: string) => {
    const e = editEmail.trim().toLowerCase();
    if (e && !isEmail(e)) return setEditError(t('contacts.errEmail'));
    onChange(contacts.map((c) => (c.id === id ? { ...c, email: e || undefined } : c)));
    setEditing(undefined);
    setEditError(undefined);
  };

  const add = () => {
    const normalized = normalizePhone(phone, country);
    if (!name.trim()) return setError(t('contacts.errName'));
    if (!normalized) return setError(t('contacts.errPhone'));
    if (contacts.some((c) => c.phone === normalized)) return setError(t('contacts.errDuplicate'));
    const mail = email.trim().toLowerCase();
    if (mail && !isEmail(mail)) {
      setError(undefined);
      return setEmailError(t('contacts.errEmail'));
    }
    onChange([...contacts, { id: uid(), name: name.trim(), phone: normalized, email: mail || undefined, relation: relation.trim() || undefined }]);
    setName('');
    setPhone('');
    setRelation('');
    setEmail('');
    setError(undefined);
    setEmailError(undefined);
  };

  const remaining = Math.max(0, MIN_CONTACTS - contacts.length);

  return (
    <View style={{ gap: space(3) }}>
      <P muted>
        {remaining > 1
          ? t('contacts.addMore', { count: remaining, have: contacts.length, max: max })
          : remaining === 1
            ? t('contacts.addOneMore', { have: contacts.length, max: max })
            : t('contacts.count', { have: contacts.length, max: max }) + (contacts.length < max ? t('contacts.recommend') : '')}
      </P>
      <P muted>{t('contacts.whatsapp')}</P>

      {contacts.map((c, i) => (
        <Card key={c.id}>
         <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>
              {i + 1}. {c.name}
              {i < MIN_CONTACTS ? <Text style={{ color: colors.muted, fontWeight: '400' }}>{t('contacts.required')}</Text> : null}
            </Text>
            <Text style={{ color: colors.muted }}>
              {c.phone}
              {c.relation ? ` · ${c.relation}` : ''}
            </Text>
            {c.email ? <Text style={{ color: colors.muted }}>{c.email}</Text> : null}
            {editing !== c.id ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => {
                  setEditing(c.id);
                  setEditEmail(c.email ?? '');
                  setEditError(undefined);
                }}
              >
                <Text style={{ color: colors.mint, fontWeight: '700', marginTop: 4 }}>{c.email ? t('contacts.changeEmail') : t('contacts.addEmail')}</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => onChange(contacts.filter((x) => x.id !== c.id))}
            hitSlop={10}
            accessibilityLabel={t('contacts.removeA11y', { name: c.name })}
          >
            <Text style={{ color: colors.red, fontWeight: '700' }}>{t('contacts.remove')}</Text>
          </Pressable>
         </View>
          {editing === c.id ? (
            <View style={{ marginTop: space(3) }}>
              <Field
                label={t('contacts.email')}
                value={editEmail}
                onChangeText={setEditEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                error={editError}
                hint={t('contacts.emailHint')}
              />
              <View style={{ flexDirection: 'row', gap: space(2) }}>
                <Button title={t('common.save')} onPress={() => saveEmail(c.id)} style={{ flex: 1 }} />
                <Button title={t('common.cancel')} variant="secondary" onPress={() => setEditing(undefined)} style={{ flex: 1 }} />
              </View>
            </View>
          ) : null}
        </Card>
      ))}

      {contacts.length >= max && max < MAX_CONTACTS ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/plans')}>
          <P muted>
            {t('plan.contactsLocked')} <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('plan.seePlans')}</Text>
          </P>
        </Pressable>
      ) : null}

      {contacts.length < max ? (
        <Card>
          <Field label={t('contacts.name')} value={name} onChangeText={setName} placeholder={t('contacts.namePlaceholder')} autoCapitalize="words" />
          <View style={{ marginBottom: space(3) }}>
            <CountryPicker label={t('contacts.country')} value={country} onChange={setCountry} showName />
          </View>
          <Field
            label={t('contacts.phone')}
            value={phone}
            onChangeText={setPhone}
            placeholder={country === 'NG' ? '0803 123 4567' : undefined}
            keyboardType="phone-pad"
            error={error}
            hint={t('contacts.phoneHint')}
          />
          <Field
            label={t('contacts.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={emailError}
            hint={t('contacts.emailHint')}
          />
          <Field label={t('contacts.relation')} value={relation} onChangeText={setRelation} placeholder={t('contacts.relationPlaceholder')} />
          <Button title={t('contacts.add')} onPress={add} />
        </Card>
      ) : null}
    </View>
  );
}
