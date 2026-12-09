package expo.modules.leitornotificacoes

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

/**
 * Recebe as notificações do celular (com a permissão dada pelo usuário) e guarda só as
 * de apps de banco que falam de dinheiro (têm "R$"). Todo o resto é descartado na hora.
 */
class OuvinteNotificacoes : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    try {
      if (sbn == null) return
      val pacote = sbn.packageName ?: return
      val banco = Armazem.APPS_PERMITIDOS[pacote] ?: return
      if (!Armazem.ativo(this)) return
      // notificação "resumo" de grupo não tem o texto da compra
      if ((sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

      val extras = sbn.notification.extras ?: return
      val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.take(200) ?: ""
      val texto = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))
        ?.toString()?.take(500) ?: ""
      if (!(titulo + " " + texto).contains("R$")) return

      // mesmo aviso publicado de novo em poucos minutos: ignora
      val assinatura = sbn.key + "|" + (titulo + "|" + texto).hashCode()
      val agora = System.currentTimeMillis()
      if (Armazem.jaVistoAgora(this, assinatura, agora)) return

      val item = JSONObject()
      item.put("id", sbn.key + "|" + sbn.postTime)
      item.put("pacote", pacote)
      item.put("banco", banco)
      item.put("titulo", titulo)
      item.put("texto", texto)
      item.put("quando", sbn.postTime)
      Armazem.adicionar(this, item)
      // lança já, sem precisar abrir o app
      TarefaImportar.iniciar(applicationContext)
    } catch (e: Exception) {
      // nunca derrubar o serviço por causa de uma notificação estranha
    }
  }
}
