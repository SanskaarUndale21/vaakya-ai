import 'dart:async';
import 'dart:io';

import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

/// End of utterance = 2.5 s of quiet after speech. People with aphasia pause
/// mid-word, so a normal short cut-off would chop their answers (spec 10).
const endOfSpeech = Duration(milliseconds: 2500);

class Utterance {
  Utterance(this.file, this.latencyMs);
  final File file;
  final int? latencyMs;
}

/// Records one answer with a simple energy-threshold voice activity detector
/// built on the recorder's amplitude stream (dBFS).
class AnswerListener {
  final _rec = AudioRecorder();
  StreamSubscription<Amplitude>? _sub;
  Completer<Utterance?>? _pending;
  Timer? _timeout;

  Future<bool> ensurePermission() => _rec.hasPermission();

  Future<Utterance?> listen(int timeoutSec, {void Function()? onSpeechStart}) async {
    await cancel();
    final dir = await getTemporaryDirectory();
    final path = '${dir.path}/turn_${DateTime.now().millisecondsSinceEpoch}.wav';
    await _rec.start(
      const RecordConfig(encoder: AudioEncoder.wav, sampleRate: 16000, numChannels: 1, echoCancel: true, noiseSuppress: true),
      path: path,
    );
    final done = Completer<Utterance?>();
    _pending = done;
    final started = DateTime.now();
    var floor = -60.0;
    var speaking = false;
    DateTime? loudSince;
    DateTime? quietSince;
    int? latency;

    Future<void> finish(bool speech) async {
      if (done.isCompleted) return;
      _timeout?.cancel();
      await _sub?.cancel();
      _sub = null;
      final out = await _rec.stop();
      done.complete(speech && out != null ? Utterance(File(out), latency) : null);
    }

    _timeout = Timer(Duration(seconds: timeoutSec), () => finish(false));
    _sub = _rec.onAmplitudeChanged(const Duration(milliseconds: 100)).listen((a) {
      final now = DateTime.now();
      final db = a.current.isFinite ? a.current : -160.0;
      // Learn the room's noise floor during the first 400 ms.
      if (now.difference(started).inMilliseconds < 400) {
        floor = db > floor ? db : floor;
        return;
      }
      final threshold = (floor + 12).clamp(-45.0, -20.0);
      if (db > threshold) {
        quietSince = null;
        loudSince ??= now;
        if (!speaking && now.difference(loudSince!).inMilliseconds > 150) {
          speaking = true;
          latency ??= now.difference(started).inMilliseconds;
          _timeout?.cancel(); // they started answering; wait for them to finish
          onSpeechStart?.call();
        }
      } else {
        loudSince = null;
        if (speaking) {
          quietSince ??= now;
          if (now.difference(quietSince!) > endOfSpeech) finish(true);
        }
      }
    });
    return done.future;
  }

  Future<void> cancel() async {
    _timeout?.cancel();
    await _sub?.cancel();
    _sub = null;
    if (_pending != null && !_pending!.isCompleted) {
      _pending!.complete(null);
      if (await _rec.isRecording()) await _rec.stop();
    }
  }

  Future<void> dispose() async {
    await cancel();
    await _rec.dispose();
  }
}
