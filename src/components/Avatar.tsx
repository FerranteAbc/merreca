import { useState } from 'react';
import { Image, View } from 'react-native';
import { useTema } from '../tema';
import { Texto } from './Texto';

/** Foto de perfil, ou a inicial do nome quando não há foto. */
export function Avatar({ tamanho, borda = 2 }: { tamanho: number; borda?: number }) {
  const { c, nome, foto } = useTema();
  // ex.: backup restaurado em outro celular, onde o arquivo da foto não existe
  const [falhou, setFalhou] = useState<string | null>(null);
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: c.card,
        borderWidth: borda,
        borderColor: c.destaque,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {foto && falhou !== foto ? (
        <Image source={{ uri: foto }} onError={() => setFalhou(foto)} style={{ width: '100%', height: '100%' }} accessibilityLabel="Foto de perfil" />
      ) : (
        <Texto variante="destaque" style={{ fontSize: tamanho * 0.4, lineHeight: tamanho * 0.5 }}>
          {nome.charAt(0).toUpperCase()}
        </Texto>
      )}
    </View>
  );
}
