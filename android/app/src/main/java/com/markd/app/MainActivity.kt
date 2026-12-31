package com.markd.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.ui.res.painterResource
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

private data class Pixel(val x: Int, val y: Int, val color: Color)
private val palette = listOf(
    Color(0xFF111827), Color(0xFFFFFFFF), Color(0xFFEF4444),
    Color(0xFFF97316), Color(0xFFFACC15), Color(0xFF22C55E),
    Color(0xFF06B6D4), Color(0xFF3B82F6), Color(0xFF8B5CF6),
    Color(0xFFEC4899), Color(0xFF92400E), Color(0xFF9CA3AF)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MarkdApp() }
    }
}

@Composable
private fun MarkdApp() {
    var selectedColor by remember { mutableStateOf(palette[2]) }
    var isErasing by remember { mutableStateOf(false) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var pan by remember { mutableStateOf(Offset.Zero) }
    var viewportSize by remember { mutableStateOf(IntSize.Zero) }
    var activeWorld by remember { mutableStateOf("Controlled") }
    var pixels by remember {
        mutableStateOf(
            listOf(
                Pixel(0, 0, Color(0xFFEF4444)), Pixel(1, 0, Color(0xFFF97316)),
                Pixel(2, 0, Color(0xFFFACC15)), Pixel(3, 0, Color(0xFF22C55E)),
                Pixel(0, 1, Color(0xFF3B82F6)), Pixel(1, 1, Color(0xFF8B5CF6)),
                Pixel(2, 1, Color(0xFFEC4899)), Pixel(-1, 0, Color(0xFF06B6D4))
            )
        )
    }

    fun fitArtwork() {
        if (pixels.isEmpty() || viewportSize.width == 0 || viewportSize.height == 0) {
            zoom = 1f
            pan = Offset.Zero
            return
        }
        val minX = pixels.minOf { it.x }
        val maxX = pixels.maxOf { it.x }
        val minY = pixels.minOf { it.y }
        val maxY = pixels.maxOf { it.y }
        val spanX = (maxX - minX + 1).toFloat()
        val spanY = (maxY - minY + 1).toFloat()
        val nextZoom = min(
            viewportSize.width * 0.72f / (spanX * 24f),
            viewportSize.height * 0.72f / (spanY * 24f)
        ).coerceIn(0.12f, 8f)
        zoom = nextZoom
        val cell = 24f * nextZoom
        pan = Offset(
            -((minX + maxX) / 2f) * cell,
            -((minY + maxY) / 2f) * cell
        )
    }

    MaterialTheme(colorScheme = darkColorScheme(
        background = Color(0xFF090D16), surface = Color(0xFF111827),
        primary = Color(0xFF7C9CFF), onBackground = Color(0xFFF8FAFC),
        onSurface = Color(0xFFF8FAFC)
    )) {
        Column(Modifier.fillMaxSize().background(Color(0xFF090D16))) {
            Row(
                Modifier.fillMaxWidth().background(Color(0xFF111827)).padding(horizontal = 18.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Image(painter = painterResource(R.drawable.markd_symbol), contentDescription = "Markd logo", modifier = Modifier.size(38.dp))
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text("Markd", fontSize = 20.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                    Text("ONE WORLD. EVERY PIXEL.", fontSize = 9.sp, color = Color(0xFF94A3B8), letterSpacing = 1.4.sp)
                }
                Surface(shape = RoundedCornerShape(50), color = Color(0xFF1E293B)) {
                    Text("●  LOCAL PREVIEW", Modifier.padding(horizontal = 10.dp, vertical = 7.dp), color = Color(0xFFFBBF24), fontSize = 10.sp)
                }
            }

            UpdateChecker()

            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("WORLD", color = Color(0xFF64748B), fontSize = 10.sp)
                Spacer(Modifier.width(8.dp))
                FilterChip(selected = activeWorld == "Controlled", onClick = { activeWorld = "Controlled" }, label = { Text("Controlled") })
                Spacer(Modifier.width(6.dp))
                FilterChip(selected = activeWorld == "Anarchy", onClick = { activeWorld = "Anarchy" }, label = { Text("Anarchy") })
                Spacer(Modifier.weight(1f))
                Text("${(zoom * 100).toInt()}%", color = Color(0xFF94A3B8), fontSize = 12.sp)
            }

            Box(
                Modifier.weight(1f).fillMaxWidth().padding(horizontal = 8.dp)
                    .background(Color(0xFF050810), RoundedCornerShape(16.dp))
            ) {
                Canvas(
                    Modifier.fillMaxSize().onSizeChanged { viewportSize = it }
                        .pointerInput(Unit) {
                            detectTransformGestures { centroid, panChange, zoomChange, _ ->
                                val nextZoom = (zoom * zoomChange).coerceIn(0.12f, 8f)
                                val ratio = nextZoom / zoom
                                pan = centroid + (pan - centroid) * ratio + panChange
                                zoom = nextZoom
                            }
                        }
                        .pointerInput(zoom, pan, selectedColor, isErasing) {
                            detectTapGestures { point ->
                                val cell = 24f * zoom
                                val worldX = floor((point.x - size.width / 2f - pan.x) / cell).toInt()
                                val worldY = floor((point.y - size.height / 2f - pan.y) / cell).toInt()
                                pixels = if (isErasing) {
                                    pixels.filterNot { it.x == worldX && it.y == worldY }
                                } else {
                                    pixels.filterNot { it.x == worldX && it.y == worldY } +
                                        Pixel(worldX, worldY, selectedColor)
                                }
                            }
                        }
                ) {
                    drawRect(Color(0xFF080D18))
                    val cell = 24f * zoom
                    val center = Offset(size.width / 2f + pan.x, size.height / 2f + pan.y)
                    val left = center.x + floor((-center.x) / cell) * cell
                    val top = center.y + floor((-center.y) / cell) * cell
                    if (cell >= 7f) {
                        var x = left
                        while (x < size.width) {
                            drawLine(Color(0xFF172033), Offset(x, 0f), Offset(x, size.height), 1f)
                            x += cell
                        }
                        var y = top
                        while (y < size.height) {
                            drawLine(Color(0xFF172033), Offset(0f, y), Offset(size.width, y), 1f)
                            y += cell
                        }
                    }
                    drawLine(Color(0xFF334155), Offset(center.x, 0f), Offset(center.x, size.height), 1f)
                    drawLine(Color(0xFF334155), Offset(0f, center.y), Offset(size.width, center.y), 1f)
                    pixels.forEach { pixel ->
                        val px = center.x + pixel.x * cell
                        val py = center.y + pixel.y * cell
                        val inset = if (cell > 4f) 1f else 0f
                        val drawnSize = (cell - inset * 2f).coerceAtLeast(0.5f)
                        drawRect(pixel.color, Offset(px + inset, py + inset), androidx.compose.ui.geometry.Size(drawnSize, drawnSize))
                    }
                }

                Surface(Modifier.align(Alignment.TopStart).padding(12.dp), color = Color(0xCC111827), shape = RoundedCornerShape(10.dp)) {
                    Text(
                        if (isErasing) "Tap pixels to erase  •  Pinch to zoom  •  Drag to move"
                        else "Tap to place  •  Pinch to zoom  •  Drag to move",
                        Modifier.padding(horizontal = 10.dp, vertical = 8.dp), fontSize = 10.sp, color = Color(0xFFCBD5E1)
                    )
                }

                Column(Modifier.align(Alignment.BottomEnd).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton(onClick = { zoom = (zoom * 1.25f).coerceAtMost(8f) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(46.dp)) { Text("+", fontSize = 22.sp) }
                    FilledTonalButton(onClick = { zoom = (zoom / 1.25f).coerceAtLeast(0.12f) }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(46.dp)) { Text("−", fontSize = 22.sp) }
                    FilledTonalButton(onClick = { zoom = 1f; pan = Offset.Zero }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(46.dp)) { Text("1:1", fontSize = 12.sp) }
                    FilledTonalButton(onClick = { pan = Offset.Zero }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(46.dp)) { Text("⌖", fontSize = 20.sp) }
                    FilledTonalButton(onClick = { fitArtwork() }, contentPadding = PaddingValues(0.dp), modifier = Modifier.size(46.dp)) { Text("⤢", fontSize = 20.sp) }
                }
            }

            Column(Modifier.fillMaxWidth().background(Color(0xFF111827)).padding(top = 12.dp, bottom = 18.dp)) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("TOOLS & COLOURS", color = Color(0xFF94A3B8), fontSize = 10.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, letterSpacing = 1.sp)
                    Spacer(Modifier.weight(1f))
                    Text("LOCAL CANVAS", color = Color(0xFFFBBF24), fontSize = 10.sp)
                }
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    FilterChip(
                        selected = !isErasing,
                        onClick = { isErasing = false },
                        label = { Text("✎  Draw") }
                    )
                    FilterChip(
                        selected = isErasing,
                        onClick = { isErasing = true },
                        label = { Text("⌫  Eraser") }
                    )
                    Spacer(Modifier.weight(1f))
                    Text("${pixels.size} pixels", color = Color(0xFF94A3B8), fontSize = 11.sp)
                }
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 14.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    palette.forEach { color ->
                        Box(
                            Modifier.size(34.dp).background(color, CircleShape)
                                .then(if (selectedColor == color && !isErasing) Modifier.border(3.dp, Color.White, CircleShape) else Modifier)
                                .pointerInput(color) { detectTapGestures { selectedColor = color; isErasing = false } }
                        )
                    }
                }
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Tap a pixel to remove it in Eraser mode", color = Color(0xFF64748B), fontSize = 10.sp, modifier = Modifier.weight(1f))
                    TextButton(onClick = { pixels = emptyList() }) { Text("Clear all") }
                }
            }
        }
    }
}
