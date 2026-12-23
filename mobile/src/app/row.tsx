import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Field, Pills, Sheet } from '@/components/form';
import { Button, ListMessage } from '@/components/ui';
import { attempt } from '@/lib/admin';
import { deleteRow, insertRow, keyOfTable, readRow, updateRow, type Cell, type Column, type Place, type RowKey } from '@/lib/databases';
import { useT } from '@/lib/i18n';
import { forget, useLoad } from '@/lib/use-load';

const EMPTY = '\0null';
const BY_SERVER = '\0server';

function CellField({ column, value, isNew, onChange }: { column: Column; value: Cell | undefined; isNew: boolean; onChange: (value: Cell | undefined) => void }) {
  const t = useT();
  const label = `${column.name} · ${column.type}`;
  const options = column.options ?? (column.type === 'boolean' ? ['true', 'false'] : null);
  // PostgreSQL gives and takes both forms of a logical value, the list has only one of them.
  const shown = column.type === 'boolean' && value ? (value.startsWith('t') ? 'true' : 'false') : value;
  if (options) {
    return (
      <Pills
        label={label} value={shown ?? (value === undefined ? BY_SERVER : EMPTY)}
        onChange={(next) => onChange(next === EMPTY ? null : next === BY_SERVER ? undefined : next)}
        options={[...(isNew ? [[BY_SERVER, t('Filled in by the server')] as const] : []), ...options.map((option) => [option, option] as const), ...(column.required ? [] : [[EMPTY, 'NULL'] as const])]}
      />
    );
  }
  const isText = /^(text|character|json)/.test(column.type);
  return (
    <View style={{ gap: 6 }}>
      <Field
        label={label} value={value ?? ''} onChangeText={onChange} multiline={isText} autoCapitalize="none" autoCorrect={false}
        keyboardType={/^(smallint|integer|bigint|numeric|real|double)/.test(column.type) ? 'numbers-and-punctuation' : 'default'}
        placeholder={isNew && value === undefined && column.hasDefault ? t('Filled in by the server') : 'NULL'}
      />
      {typeof value === 'string' && !column.required && <Button title={t('Make it empty (NULL)')} onPress={() => onChange(null)} />}
    </View>
  );
}

export default function RowScreen() {
  const t = useT();
  const { database = '', schema = '', table = '', rowKey } = useLocalSearchParams<Place & { rowKey?: string }>();
  const place = { database, schema, table };
  const key = rowKey ? JSON.parse(rowKey) as RowKey : null;
  const name = `row ${keyOfTable(place)} ${rowKey ?? ''}`;
  const { data, error, pull } = useLoad(name, () => readRow(place, key));
  // Only what the person has changed is sent, so the server can fill in the rest of a new row.
  const [edited, setEdited] = useState<Record<string, Cell | undefined>>({});
  const [isBusy, setBusy] = useState(false);
  const changes = Object.fromEntries(Object.entries(edited).filter((item): item is [string, Cell] => item[1] !== undefined));

  async function finish(work: () => Promise<unknown>) {
    setBusy(true);
    const isDone = await attempt(work);
    setBusy(false);
    if (!isDone) return;
    forget(name);
    forget(keyOfTable(place));
    router.back();
  }
  const remove = () => Alert.alert(t('Delete this row?'), table, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => void finish(() => deleteRow(place, key!)) },
  ]);

  return (
    <Sheet title={key ? t('Row') : t('New row')} note={`${database} · ${table}`}>
      {data ? data.columns.map((column, index) => {
        const value = Object.hasOwn(edited, column.name) ? edited[column.name] : key ? data.values[index] : undefined;
        if (column.readonly) return key && <Field key={column.name} label={`${column.name} · ${column.type}`} value={value ?? 'NULL'} onChangeText={() => {}} />;
        return (
          <CellField
            key={column.name} column={column} value={value} isNew={!key}
            onChange={(next) => setEdited((now) => ({ ...now, [column.name]: next }))}
          />
        );
      }) : <ListMessage error={error} isLoading text="" onRetry={pull} />}
      {data && (
        <Button
          title={t('Save')} icon="check" kind="primary" busy={isBusy} disabled={key !== null && !Object.keys(changes).length}
          onPress={() => void finish(() => (key ? updateRow(place, key, changes) : insertRow(place, changes)))}
        />
      )}
      {data && key && <Button title={t('Delete')} icon="trash" kind="danger" disabled={isBusy} onPress={remove} />}
    </Sheet>
  );
}
