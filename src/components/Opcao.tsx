import type { ReactNode } from 'react';
import { View } from 'react-native';
import { espaco, fonte, raio, useTema } from '../tema';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone } from './ui';

/** Cada opção é um cartão arredondado separado (estilo lista de perfil). */
export function Opcao({ icone, texto, detalhe, onPress, direita, perigo }: {
  icone: string;
  texto: string;
  detalhe?: string;
  onPress?: () => void;
  direita?: ReactNode;
  perigo?: boolean;
}) {
  const { c } = useTema();
  return (
    <Tocavel
      escala={0.98}
      disabled={!onPress}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: espaco.md,
        backgroundColor: c.card,
        borderRadius: raio.lg,
        paddingHorizontal: espaco.lg,
        paddingVertical: 18,
        marginBottom: 10,
      }}
    >
      <Icone nome={icone} size={24} color={perigo ? c.despesa : c.texto} />
      <View style={{ flex: 1 }}>
        <Texto variante="subtitulo" cor={perigo ? c.despesa : c.texto} style={{ fontFamily: fonte.semi }}>
          {texto}
        </Texto>
        {detalhe && <Texto variante="legenda" style={{ marginTop: 2 }}>{detalhe}</Texto>}
      </View>
      {direita ?? (onPress && <Icone nome="chevron-right" size={22} color={c.textoSec} />)}
    </Tocavel>
  );
}

export function Secao({ titulo }: { titulo: string }) {
  return (
    <Texto variante="subtitulo" sec style={{ marginTop: espaco.lg, marginBottom: espaco.sm, marginLeft: 4, fontFamily: fonte.semi }}>
      {titulo}
    </Texto>
  );
}
