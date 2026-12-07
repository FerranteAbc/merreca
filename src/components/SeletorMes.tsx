import * as Haptics from 'expo-haptics';
import { View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { useState } from 'react';
import { espaco, raio, useTema } from '../tema';
import { deslocarMes, mesAtual, nomeDoMes } from '../utils/formato';
import { Texto } from './Texto';
import { Tocavel } from './Tocavel';
import { Icone } from './ui';

type Props = { anoMes: string; onChange: (anoMes: string) => void };

/** Pílula "‹ dezembro de 2026 ›" com o nome do mês deslizando na direção da troca. */
export function SeletorMes({ anoMes, onChange }: Props) {
  const { c } = useTema();
  const [direcao, setDirecao] = useState<1 | -1>(1);
  const ehMesAtual = anoMes >= mesAtual();

  function mudar(delta: 1 | -1) {
    setDirecao(delta);
    Haptics.selectionAsync();
    onChange(deslocarMes(anoMes, delta));
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: c.card,
        borderRadius: raio.total,
        padding: 4,
        marginVertical: espaco.sm,
      }}
    >
      <Tocavel hitSlop={10} onPress={() => mudar(-1)} style={{ padding: 6 }}>
        <Icone nome="chevron-left" size={24} color={c.texto} />
      </Tocavel>
      <Animated.View key={anoMes} entering={(direcao === 1 ? FadeInRight : FadeInLeft).duration(250)}>
        <Texto variante="forte" style={{ textTransform: 'capitalize' }}>
          {nomeDoMes(anoMes)}
        </Texto>
      </Animated.View>
      <Tocavel hitSlop={10} disabled={ehMesAtual} onPress={() => mudar(1)} style={{ padding: 6 }}>
        <Icone nome="chevron-right" size={24} color={ehMesAtual ? c.inativo : c.texto} />
      </Tocavel>
    </View>
  );
}
