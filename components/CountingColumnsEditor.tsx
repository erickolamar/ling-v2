import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput } from '@/components/kit/LingTextInput';

import { activePalette as p } from '@/utils/activePalette';
import type { CountingColumn } from '@/utils/types';

type Props = {
  columnsData: string;
  primary: string;
  secondary: string;
  onChange: (next: { columnsData: string; primary: string; secondary: string }) => void;
};

const DEFAULT_COLUMNS: CountingColumn[] = [
  { id: 'nom', label: 'Nom complet', type: 'text', required: true },
  { id: 'ville', label: 'Ville', type: 'text', required: true },
  { id: 'telephone', label: 'Téléphone', type: 'text' },
  { id: 'entreprise', label: 'Entreprise', type: 'text' },
  { id: 'source', label: 'Source du contact', type: 'text' },
];

function parseColumns(raw: string): CountingColumn[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) {
      return parsed.map((item, index) => ({
        id: String(item.id ?? `col-${index}`),
        label: String(item.label ?? `Colonne ${index + 1}`),
        type: ['text', 'number', 'boolean', 'select'].includes(item.type) ? item.type : 'text',
        required: Boolean(item.required),
        options: Array.isArray(item.options) ? item.options.map(String) : undefined,
      }));
    }
  } catch {
    // ignore
  }
  return DEFAULT_COLUMNS;
}

function split(raw: string): string[] {
  return raw.split(',').map((item) => item.trim()).filter(Boolean);
}

export function CountingColumnsEditor({ columnsData, primary, secondary, onChange }: Props) {
  const columns = parseColumns(columnsData);
  const primaryIds = split(primary);
  const secondaryIds = split(secondary);
  const primaryColumns = primaryIds.map((id) => columns.find((column) => column.id === id)).filter((column): column is CountingColumn => Boolean(column));
  const secondaryColumns = secondaryIds.map((id) => columns.find((column) => column.id === id)).filter((column): column is CountingColumn => Boolean(column));
  const visible = [...primaryColumns, ...secondaryColumns];
  const primaryCount = Math.min(2, primaryColumns.length);

  const commit = (nextColumns: CountingColumn[], nextPrimary: string[], nextSecondary: string[]) => {
    onChange({
      columnsData: JSON.stringify(nextColumns),
      primary: nextPrimary.join(','),
      secondary: nextSecondary.join(','),
    });
  };

  const updateColumn = (id: string, patch: Partial<CountingColumn>) => {
    const next = columns.map((column) => (column.id === id ? { ...column, ...patch } : column));
    commit(next, primaryIds, secondaryIds);
  };

  const addSecondary = () => {
    if (secondaryColumns.length >= 3) return;
    const index = columns.length + 1;
    const nextColumn: CountingColumn = { id: `col-${Date.now().toString(36)}`, label: `Information ${index}`, type: 'text' };
    const nextColumns = [...columns, nextColumn];
    commit(nextColumns, primaryIds, [...secondaryIds, nextColumn.id]);
  };

  const removeSecondary = (id: string) => {
    const nextColumns = columns.filter((column) => column.id !== id);
    commit(nextColumns, primaryIds, secondaryIds.filter((item) => item !== id));
  };

  return (
    <View style={styles.root}>
      <Text style={styles.section}>COLONNES DE LA LISTE</Text>
      <Text style={styles.hint}>
        Maximum 5 colonnes : 2 informations principales et 3 secondaires.
        La valeur suivie correspond au nombre de lignes ajoutées.
      </Text>

      <Text style={styles.groupTitle}>Informations principales <Text style={styles.count}>{primaryCount}/2</Text></Text>
      {primaryColumns.slice(0, 2).map((column, index) => (
        <ColumnRow
          key={column.id}
          index={index + 1}
          column={column}
          required={Boolean(column.required)}
          onLabel={(label) => updateColumn(column.id, { label })}
          onFormat={(patch) => updateColumn(column.id, patch)}
          onRequired={() => updateColumn(column.id, { required: !column.required })}
        />
      ))}
      {primaryColumns.length < 2 ? (
        <Pressable
          onPress={() => {
            const index = columns.length + 1;
            const nextColumn: CountingColumn = { id: `col-${Date.now().toString(36)}`, label: `Information ${index}`, type: 'text', required: true };
            commit([...columns, nextColumn], [...primaryIds, nextColumn.id], secondaryIds);
          }}
          style={styles.addOutline}
        >
          <Ionicons name="add" size={15} color={p.primary} />
          <Text style={styles.addOutlineText}>Ajouter une information principale</Text>
        </Pressable>
      ) : null}

      <Text style={styles.groupTitle}>Informations secondaires <Text style={styles.count}>{secondaryColumns.length}/3</Text></Text>
      {secondaryColumns.map((column, index) => (
        <ColumnRow
          key={column.id}
          index={primaryColumns.length + index + 1}
          column={column}
          required={Boolean(column.required)}
          onLabel={(label) => updateColumn(column.id, { label })}
          onFormat={(patch) => updateColumn(column.id, patch)}
          onRequired={() => updateColumn(column.id, { required: !column.required })}
          onRemove={() => removeSecondary(column.id)}
        />
      ))}
      {secondaryColumns.length < 3 ? (
        <Pressable onPress={addSecondary} style={styles.addOutline}>
          <Ionicons name="add" size={15} color={p.primary} />
          <Text style={styles.addOutlineText}>Ajouter une colonne secondaire</Text>
        </Pressable>
      ) : null}

      <Text style={styles.previewTitle}>Aperçu affichage</Text>
      <View style={styles.preview}>
        <View style={styles.avatar}><Text style={styles.avatarText}>JD</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.previewName}>{visible[0]?.label ? 'Jean Dupont' : 'Nom'}</Text>
          <Text style={styles.previewMeta} numberOfLines={1}>
            {visible.slice(1).map((column) => `${column.label} : exemple`).join(' · ') || 'Vos informations apparaîtront ici'}
          </Text>
        </View>
      </View>
      <Text style={styles.hint}>La saisie se fera ensuite champ par champ, dans l’ordre de cette liste.</Text>
    </View>
  );
}

function ColumnRow({
  index,
  column,
  required,
  onLabel,
  onRequired,
  onFormat,
  onRemove,
}: {
  index: number;
  column: CountingColumn;
  required: boolean;
  onLabel: (value: string) => void;
  onRequired: () => void;
  onFormat: (patch: Partial<CountingColumn>) => void;
  onRemove?: () => void;
}) {
  const [formatOpen,setFormatOpen]=useState(false);
  const [choices,setChoices]=useState((column.options??[]).join(', '));
  const formats=[['text','Texte'],['number','Nombre'],['boolean','Oui / non'],['select','Choix']] as const;
  return (
    <View style={{gap:4}}>
    <View style={styles.row}>
      <View style={styles.index}><Text style={styles.indexText}>{index}</Text></View>
      <TextInput
        accessibilityLabel={`Libellé de la colonne ${index}`}
        value={column.label}
        onChangeText={onLabel}
        placeholder="Libellé"
        placeholderTextColor={p.textMuted}
        style={styles.input}
      />
      <Pressable onPress={onRequired} style={[styles.required, required && styles.requiredActive]}>
        <Text style={[styles.requiredText, required && styles.requiredTextActive]}>{required ? 'Obligatoire' : 'Optionnelle'}</Text>
      </Pressable>
      {onRemove ? (
        <Pressable onPress={onRemove} style={styles.remove}>
          <Ionicons name="close" size={15} color={p.danger} />
        </Pressable>
      ) : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Format de la colonne ${index}`} onPress={()=>setFormatOpen(!formatOpen)} style={{paddingVertical:7}}>
      <Text style={styles.hint}>{formats.find(([type])=>type===column.type)?.[1]??'Texte'} · {formatOpen?'Fermer':'Format de la colonne'}</Text>
    </Pressable>
    {formatOpen?<View style={{gap:6}}>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{formats.map(([type,label])=><Pressable key={type} accessibilityRole="button" accessibilityLabel={label+' colonne '+index}
        style={[styles.required,column.type===type&&styles.requiredActive]} onPress={()=>{onFormat({type,...(type==='select'?{options:column.options?.length?column.options:['Choix 1','Choix 2']}:{})});if(type==='select'&&!column.options?.length)setChoices('Choix 1, Choix 2');}}>
        <Text style={[styles.requiredText,column.type===type&&styles.requiredTextActive]}>{label}</Text></Pressable>)}</View>
      {column.type==='select'?<TextInput accessibilityLabel={`Choix de la colonne ${index}`} value={choices} onChangeText={(value)=>{setChoices(value);onFormat({options:value.split(',').map((item)=>item.trim()).filter(Boolean)});}}
        placeholder="Choix séparés par une virgule" placeholderTextColor={p.textMuted} style={[styles.input,{borderWidth:1,borderColor:p.border,borderRadius:8,padding:8,minHeight:40}]} />:null}
    </View>:null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 7, marginTop: 6 },
  section: { color: p.primary, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  hint: { color: p.textMuted, fontSize: 12, lineHeight: 16 },
  groupTitle: { color: p.text, fontSize: 12, fontWeight: '800', marginTop: 5 },
  count: { color: p.primary, fontSize: 12 },
  row: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 9, borderWidth: 1, flexDirection: 'row', gap: 5, padding: 6 },
  index: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, height: 24, justifyContent: 'center', width: 24 },
  indexText: { color: p.primary, fontSize: 12, fontWeight: '900' },
  input: { color: p.text, flex: 1, fontSize: 20, minWidth: 0, paddingVertical: 4, fontWeight: '700', minHeight: 60, },
  required: { borderColor: p.border, borderRadius: 99, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 4 },
  requiredActive: { backgroundColor: p.primary, borderColor: p.primary },
  requiredText: { color: p.textMuted, fontSize: 12, fontWeight: '700' },
  requiredTextActive: { color: p.background, fontWeight: '900' },
  remove: { alignItems: 'center', height: 24, justifyContent: 'center', width: 22 },
  addOutline: { alignItems: 'center', borderColor: p.primary, borderRadius: 9, borderStyle: 'dashed', borderWidth: 1, flexDirection: 'row', gap: 5, minHeight: 38, justifyContent: 'center' },
  addOutlineText: { color: p.primary, fontSize: 12, fontWeight: '800' },
  previewTitle: { color: p.textSecondary, fontSize: 12, fontWeight: '800', marginTop: 7 },
  preview: { alignItems: 'center', backgroundColor: p.surfaceSecondary, borderColor: p.border, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 9 },
  avatar: { alignItems: 'center', backgroundColor: p.primaryContainer, borderRadius: 99, height: 36, justifyContent: 'center', width: 36 },
  avatarText: { color: p.primary, fontSize: 12, fontWeight: '900' },
  previewName: { color: p.text, fontSize: 12, fontWeight: '800' },
  previewMeta: { color: p.textMuted, fontSize: 12, marginTop: 2 },
});
