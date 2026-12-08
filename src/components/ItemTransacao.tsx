import { router } from 'expo-router';
import { View } from 'react-native';
import { espaco, useDinheiro, useTema } from '../tema';
import type { Transacao } from '../db/banco';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone, IconeCirculo } from './ui';

/** Linha de transação. Tocar abre a edição. */
export function ItemTransacao({ t, detalheExtra }: { t: Transacao; detalheExtra?: string }) {
  const { c } = useTema();
  const dinheiro = useDinheiro();
  const ehDespesa = t.tipo === 'despesa';
  const titulo = t.servico_nome ?? t.categoria_nome;
  const parcela = t.parcela_total ? `${t.parcela_num}/${t.parcela_total}` : null;
  const detalhes = [detalheExtra, parcela, t.servico_nome ? t.categoria_nome : null, t.evento_nome, t.comentario || t.conta_nome].filter(Boolean).join(' · ');
  return (
    <Tocavel
      escala={0.98}
      onPress={() => router.push({ pathname: '/transacao', params: { id: String(t.id) } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: 10 }}
    >
      <IconeCirculo icone={t.servico_icone ?? t.categoria_icone} cor={t.servico_cor ?? t.categoria_cor} suave />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Texto variante="forte" numberOfLines={1} style={{ flexShrink: 1 }}>
            {titulo}
          </Texto>
          {!!t.comprovante && <Icone nome="paperclip" size={14} color={c.textoSec} />}
        </View>
        {!!detalhes && (
          <Texto variante="legenda" numberOfLines={1} style={{ marginTop: 2 }}>
            {detalhes}
          </Texto>
        )}
      </View>
      <Texto variante="forte" cor={ehDespesa ? c.texto : c.renda}>
        {ehDespesa ? '−' : '+'} {dinheiro(t.valor_centavos)}
      </Texto>
    </Tocavel>
  );
}
