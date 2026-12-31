package com.markd.app

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private data class MarkdRelease(val version: Int, val apkUrl: String)

@Composable
fun UpdateChecker() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var release by remember { mutableStateOf<MarkdRelease?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        release = withContext(Dispatchers.IO) { fetchLatestRelease() }
    }

    val available = release?.takeIf { it.version > BuildConfig.VERSION_CODE }
    if (available != null || message != null) {
        Card(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 5.dp),
            shape = RoundedCornerShape(12.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF172544))
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        if (available != null) "Markd update available" else "Markd updater",
                        color = Color.White,
                        style = MaterialTheme.typography.titleSmall
                    )
                    Text(
                        message ?: "Version ${BuildConfig.VERSION_NAME} is installed. New build ${available?.version?.plus(1)} is ready.",
                        color = Color(0xFFB8C7E8),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                if (available != null) {
                    Button(
                        enabled = !busy,
                        onClick = {
                            scope.launch {
                                if (!context.packageManager.canRequestPackageInstalls()) {
                                    val intent = Intent(
                                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                        Uri.parse("package:${context.packageName}")
                                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    context.startActivity(intent)
                                    message = "Allow installs from Markd, return here, then tap Update."
                                    return@launch
                                }
                                busy = true
                                message = "Downloading update…"
                                val result = withContext(Dispatchers.IO) {
                                    downloadAndInstall(context, available.apkUrl)
                                }
                                message = result
                                busy = false
                            }
                        }
                    ) { Text(if (busy) "Updating…" else "Update") }
                }
            }
        }
    }
}

private fun fetchLatestRelease(): MarkdRelease? {
    return try {
        val connection = URL("https://api.github.com/repos/DangleySaq/Markd/releases/latest")
            .openConnection() as HttpURLConnection
        connection.connectTimeout = 8000
        connection.readTimeout = 8000
        connection.setRequestProperty("Accept", "application/vnd.github+json")
        connection.setRequestProperty("User-Agent", "Markd-Android")
        val body = connection.inputStream.bufferedReader().use { it.readText() }
        connection.disconnect()
        val json = JSONObject(body)
        val version = (json.getString("tag_name").removePrefix("android-").toIntOrNull() ?: return null) + 1
        val assets = json.getJSONArray("assets")
        for (i in 0 until assets.length()) {
            val asset = assets.getJSONObject(i)
            if (asset.getString("name") == "markd-android.apk") {
                return MarkdRelease(version, asset.getString("browser_download_url"))
            }
        }
        null
    } catch (_: Exception) {
        null
    }
}

private suspend fun downloadAndInstall(context: Context, apkUrl: String): String {
    return try {
        val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val request = DownloadManager.Request(Uri.parse(apkUrl))
            .setTitle("Markd update")
            .setDescription("Downloading the latest Markd Android build")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, "markd-update.apk")
        val id = manager.enqueue(request)

        var status = DownloadManager.STATUS_RUNNING
        var downloadedUri: Uri? = null
        var attempts = 0
        while (attempts < 180) {
            attempts++
            delay(1000)
            val cursor = manager.query(DownloadManager.Query().setFilterById(id))
            cursor?.use {
                if (it.moveToFirst()) {
                    status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        downloadedUri = manager.getUriForDownloadedFile(id)
                    }
                }
            }
            if (status == DownloadManager.STATUS_SUCCESSFUL || status == DownloadManager.STATUS_FAILED) break
        }

        if (status != DownloadManager.STATUS_SUCCESSFUL || downloadedUri == null) {
            manager.remove(id)
            return "Download failed. Check your connection and try again."
        }

        val installIntent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(downloadedUri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        ContextCompat.startActivity(context, installIntent, null)
        "Download complete. Android is opening the installer."
    } catch (_: Exception) {
        "Couldn't install the update. Please try again."
    }
}
