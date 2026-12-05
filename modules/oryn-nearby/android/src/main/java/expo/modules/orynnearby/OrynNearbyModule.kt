package expo.modules.orynnearby

import android.util.Base64
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsClient
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine
import kotlinx.coroutines.tasks.await
import java.util.concurrent.ConcurrentHashMap

class OrynNearbyModule : Module() {
  private val serviceId = "com.oryncraft.stream"
  private val connectedEndpoints = ConcurrentHashMap.newKeySet<String>()
  private val context get() = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
  private val client: ConnectionsClient by lazy { Nearby.getConnectionsClient(context) }

  private val payloadCallback = object : PayloadCallback() {
    override fun onPayloadReceived(endpointId: String, payload: Payload) {
      if (payload.type != Payload.Type.BYTES) return
      val bytes = payload.asBytes() ?: return
      sendEvent("onBytes", mapOf("endpointId" to endpointId, "payloadBase64" to Base64.encodeToString(bytes, Base64.NO_WRAP)))
    }
    override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {}
  }

  private val lifecycleCallback = object : ConnectionLifecycleCallback() {
    override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
      sendEvent("onConnectionInitiated", mapOf(
        "endpointId" to endpointId,
        "endpointName" to info.endpointName,
        "authenticationDigits" to info.authenticationDigits,
        "isIncomingConnection" to info.isIncomingConnection
      ))
    }
    override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
      if (result.status.isSuccess) {
        connectedEndpoints.add(endpointId)
        sendEvent("onConnected", mapOf("endpointId" to endpointId))
      } else {
        connectedEndpoints.remove(endpointId)
        sendEvent("onConnectionFailed", mapOf("endpointId" to endpointId, "statusCode" to result.status.statusCode, "message" to result.status.statusMessage))
      }
    }
    override fun onDisconnected(endpointId: String) {
      connectedEndpoints.remove(endpointId)
      sendEvent("onDisconnected", mapOf("endpointId" to endpointId))
    }
  }

  private val discoveryCallback = object : EndpointDiscoveryCallback() {
    override fun onEndpointFound(endpointId: String, info: com.google.android.gms.nearby.connection.DiscoveredEndpointInfo) {
      sendEvent("onEndpointFound", mapOf("endpointId" to endpointId, "endpointName" to info.endpointName))
    }
    override fun onEndpointLost(endpointId: String) {
      sendEvent("onEndpointLost", mapOf("endpointId" to endpointId))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("OrynNearby")
    Events("onEndpointFound", "onEndpointLost", "onConnectionInitiated", "onConnected", "onConnectionFailed", "onDisconnected", "onBytes", "onState", "onError")

    AsyncFunction("startAdvertising") Coroutine { displayName: String ->
      val options = AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
      client.startAdvertising(displayName.take(64), serviceId, lifecycleCallback, options).await()
      sendEvent("onState", mapOf("state" to "advertising"))
      true
    }
    AsyncFunction("startDiscovery") { promise: Promise ->
      val options = DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
      client.startDiscovery(serviceId, discoveryCallback, options)
        .addOnSuccessListener {
          sendEvent("onState", mapOf("state" to "discovering"))
          promise.resolve(true)
        }
        .addOnFailureListener { error ->
          promise.reject("ERR_NEARBY_DISCOVERY", error.message ?: "Nearby discovery failed", error)
        }
    }
    AsyncFunction("requestConnection") Coroutine { endpointId: String, localName: String ->
      client.requestConnection(localName.take(64), endpointId, lifecycleCallback).await()
      true
    }
    AsyncFunction("acceptConnection") Coroutine { endpointId: String ->
      client.acceptConnection(endpointId, payloadCallback).await()
      true
    }
    AsyncFunction("rejectConnection") Coroutine { endpointId: String ->
      client.rejectConnection(endpointId).await()
      true
    }
    AsyncFunction("sendBytes") Coroutine { endpointId: String, payloadBase64: String ->
      if (!connectedEndpoints.contains(endpointId)) throw IllegalStateException("Nearby endpoint is not connected")
      val bytes = Base64.decode(payloadBase64, Base64.NO_WRAP)
      if (bytes.size > 900_000) throw IllegalArgumentException("Nearby message exceeds the safe 900 KB limit")
      client.sendPayload(endpointId, Payload.fromBytes(bytes)).await()
      true
    }
    AsyncFunction("stopAdvertising") { client.stopAdvertising(); true }
    AsyncFunction("stopDiscovery") { client.stopDiscovery(); true }
    AsyncFunction("disconnect") { endpointId: String ->
      client.disconnectFromEndpoint(endpointId)
      connectedEndpoints.remove(endpointId)
      true
    }
    AsyncFunction("stopAll") {
      client.stopAdvertising()
      client.stopDiscovery()
      client.stopAllEndpoints()
      connectedEndpoints.clear()
      sendEvent("onState", mapOf("state" to "stopped"))
      true
    }
    Function("connectedEndpointIds") { connectedEndpoints.toList() }
    OnDestroy {
      try { client.stopAdvertising(); client.stopDiscovery(); client.stopAllEndpoints() } catch (_: Exception) {}
      connectedEndpoints.clear()
    }
  }
}
