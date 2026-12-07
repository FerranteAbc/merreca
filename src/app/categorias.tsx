import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Texto } from '../components/Texto';
import { Tocavel } from '../components/Tocavel';
import { Icone, IconeCirculo, Segmentado } from '../components/ui';
import type { TipoTransacao } from '../constants/categorias';
import { listarCategorias, type Categoria } from '../db/banco';
import { espaco, raio, sombraSuave, useTema } from '../tema';

export default function TelaCategorias() {
  const db = useSQLiteContext();
  const { c } = useTema();
  const [tipo, setTipo] = useState<TipoTransacao>('despesa');
  const [lista, setLista] = useState<Categoria[]>([]);

  useFocusEffect(
    useCallback(() => {
      listarCategorias(db, tipo, true).then(setLista);
    }, [db, tipo]),
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        key={tipo}
        data={lista}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={{ padding: espaco.md, paddingTop: 0, paddingBottom: 110 }}
        ListHeaderComponent={
          <View style={{ marginBottom: espaco.md }}>
            <Segmentado<TipoTransacao>
              opcoes={[
                { valor: 'despesa', rotulo: 'Despesas' },
                { valor: 'renda', rotulo: 'Receitas' },
              ]}
              valor={tipo}
              onChange={setTipo}
            />
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index * 35, 350)).duration(320)}>
            <Tocavel
              escala={0.98}
              onPress={() => router.push({ pathname: '/categoria', params: { id: String(item.id) } })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: espaco.md,
                backgroundColor: c.card,
                padding: 12,
                borderRadius: raio.md,
                marginBottom: espaco.sm,
                opacity: item.ativa ? 1 : 0.5,
              }}
            >
              <IconeCirculo icone={item.icone} cor={item.cor} suave />
              <Texto variante="forte" style={{ flex: 1 }}>
                {item.nome}
              </Texto>
              {!item.ativa && <Texto variante="legenda">arquivada</Texto>}
              <Icone nome="chevron-right" size={20} color={c.textoSec} />
            </Tocavel>
          </Animated.View>
        )}
      />
      <Tocavel
        vibrar
        onPress={() => router.push({ pathname: '/categoria', params: { tipo } })}
        style={{
          position: 'absolute',
          right: 20,
          bottom: 28,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 20,
          height: 54,
          borderRadius: raio.total,
          backgroundColor: c.destaque,
          ...sombraSuave(c),
        }}
      >
        <Icone nome="plus" size={22} color={c.sobreDestaque} />
        <Texto variante="forte" cor={c.sobreDestaque}>
          Nova categoria
        </Texto>
      </Tocavel>
    </View>
  );
}
