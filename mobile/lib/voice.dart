import 'dart:async';
import 'dart:io';

import 'package:flutter_tts/flutter_tts.dart';
import 'package:just_audio/just_audio.dart';
import 'package:path_provider/path_provider.dart';

import 'api.dart';

const _locale = {'kn': 'kn-IN', 'hi': 'hi-IN', 'mr': 'mr-IN', 'en': 'en-IN'};

/// Plays coach lines: server TTS (Sarvam/ElevenLabs) when configured, the
/// phone's own text-to-speech otherwise or on any failure. Slow on purpose.
class Voice {
  Voice(this._api);
  final Api _api;
  final _tts = FlutterTts();
  final _player = AudioPlayer();
  bool useServer = false;
  bool _ready = false;

  Future<void> _init() async {
    if (_ready) return;
    await _tts.awaitSpeakCompletion(true);
    // flutter_tts: 0.5 is normal speed on Android and iOS; ~0.42 is about 0.85x.
    await _tts.setSpeechRate(0.42);
    _ready = true;
  }

  Future<void> speak(String text, String lang) async {
    if (useServer) {
      try {
        final bytes = await _api.tts(text, lang);
        if (bytes != null) {
          final dir = await getTemporaryDirectory();
          final f = File('${dir.path}/vaakya_tts_${text.hashCode}_$lang.mp3');
          await f.writeAsBytes(bytes, flush: true);
          await _player.setFilePath(f.path);
          await _player.play();
          await _player.processingStateStream.firstWhere((s) => s == ProcessingState.completed);
          return;
        }
      } catch (_) {
        // fall through to on-device speech
      }
    }
    await _init();
    final locale = _locale[lang] ?? 'hi-IN';
    final available = await _tts.isLanguageAvailable(locale);
    // Many phones lack Kannada/Marathi voices; Hindi reads romanized Indian text best.
    await _tts.setLanguage(available == true ? locale : 'hi-IN');
    await _tts.speak(text);
  }

  Future<void> stop() async {
    await _player.stop();
    await _tts.stop();
  }

  Future<void> dispose() async {
    await _player.dispose();
    await _tts.stop();
  }
}
