import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Contact } from '@/lib/types';
import { normalizePhone, uid } from '@/lib/util';
import { MAX_CONTACTS, MIN_CONTACTS } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { Button, Card, Field, P } from './ui';

/** Add / remove SOS contacts. Enforces 3 required, up to 5. */
export function ContactsEditor({ contacts, onChange }: { contacts: Contact[]; onChange: (c: Contact[]) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [error, setError] = useState<string>();

  const add = () => {
    const normalized = normalizePhone(phone);
    if (!name.trim()) return setError('Enter a name');
    if (!normalized) return setError('Enter a valid phone number, e.g. 0803 123 4567');
    if (contacts.some((c) => c.phone === normalized)) return setError('This number is already added');
    onChange([...contacts, { id: uid(), name: name.trim(), phone: normalized, relation: relation.trim() || undefined }]);
    setName('');
    setPhone('');
    setRelation('');
    setError(undefined);
  };

  const remaining = Math.max(0, MIN_CONTACTS - contacts.length);

  return (
    <View style={{ gap: space(3) }}>
      <P muted>
        {remaining > 0
          ? `Add ${remaining} more required contact${remaining > 1 ? 's' : ''} (${contacts.length}/${MAX_CONTACTS}).`
          : `${contacts.length}/${MAX_CONTACTS} contacts. ${contacts.length < MAX_CONTACTS ? 'Adding up to 5 is recommended.' : ''}`}
      </P>
      <P muted>
        Use WhatsApp numbers where possible. During an SOS your contacts get a text, and the SafeNg team may also reach
        them on WhatsApp to help find you.
      </P>

      {contacts.map((c, i) => (
        <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>
              {i + 1}. {c.name}
              {i < MIN_CONTACTS ? <Text style={{ color: colors.muted, fontWeight: '400' }}> · required</Text> : null}
            </Text>
            <Text style={{ color: colors.muted }}>
              {c.phone}
              {c.relation ? ` · ${c.relation}` : ''}
            </Text>
          </View>
          <Pressable
            onPress={() => onChange(contacts.filter((x) => x.id !== c.id))}
            hitSlop={10}
            accessibilityLabel={`Remove ${c.name}`}
          >
            <Text style={{ color: colors.red, fontWeight: '700' }}>Remove</Text>
          </Pressable>
        </Card>
      ))}

      {contacts.length < MAX_CONTACTS ? (
        <Card>
          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Mum" autoCapitalize="words" />
          <Field
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            placeholder="0803 123 4567"
            keyboardType="phone-pad"
            error={error}
            hint="Use their WhatsApp number if they have one."
          />
          <Field label="Relationship (optional)" value={relation} onChangeText={setRelation} placeholder="Sister, friend…" />
          <Button title="Add contact" onPress={add} />
        </Card>
      ) : null}
    </View>
  );
}
