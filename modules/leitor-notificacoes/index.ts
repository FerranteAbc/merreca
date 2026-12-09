// Ponte para o módulo nativo do Android. Em lugares sem o módulo (Expo Go, web) devolve null.
import { requireOptionalNativeModule } from 'expo-modules-core';

type Nativo = {
  temPermissao(): boolean;
  abrirConfiguracao(): void;
  estaAtivo(): boolean;
  definirAtivo(valor: boolean): void;
  pendentes(): string;
  remover(ids: string[]): void;
  limpar(): void;
  appsPermitidos(): string[];
};

export type NotificacaoBanco = { id: string; pacote: string; banco: string; titulo: string; texto: string; quando: number };

export const LeitorNotificacoes = requireOptionalNativeModule<Nativo>('LeitorNotificacoes');
