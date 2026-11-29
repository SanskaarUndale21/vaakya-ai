import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'listener.dart';
import 'voice.dart';

enum CallScreenState { pre, starting, live, done, redFlag, micDenied, error }

enum Mode { idle, speaking, listening, thinking }

/// Runs a practice call. The session engine runs on the server; this class
/// only executes what it sends back (speak, show picture, listen, red flag, end).
class CallController extends ChangeNotifier {
  CallController(this.api, this.patient) : voice = Voice(api);

  final Api api;
  final Patient patient;
  final Voice voice;
  final _listener = AnswerListener();

  CallScreenState screen = CallScreenState.pre;
  Mode mode = Mode.idle;
  bool demoMode = false;
  bool awaiting = false;
  String caption = '';
  String heard = '';
  String? notice;
  String? emoji;
  String? itemLabel;
  int index = 0;
  int total = 0;
  int correct = 0;

  String? _sessionId;
  bool _userEnded = false;
  bool _busy = false;
  bool _disposed = false;

  void _set(VoidCallback f) {
    if (_disposed) return;
    f();
    notifyListeners();
  }

  Future<void> start({bool forceDemo = false}) async {
    _set(() => screen = CallScreenState.starting);
    _userEnded = false;
    try {
      final s = await api.startSession(patient.id);
      _sessionId = s.sessionId;
      demoMode = s.demoMode || forceDemo;
      voice.useServer = s.tts != 'browser';
      if (s.notices.isNotEmpty) notice = s.notices.first;
      if (!demoMode && !await _listener.ensurePermission()) {
        _set(() => screen = CallScreenState.micDenied);
        return;
      }
      _set(() => screen = CallScreenState.live);
      await _send({'type': 'START'});
    } catch (e) {
      _set(() {
        notice = e.toString();
        screen = CallScreenState.error;
      });
    }
  }

  /// After the microphone was refused, continue with demo buttons instead.
  Future<void> useDemoInstead() async {
    demoMode = true;
    _set(() => screen = CallScreenState.live);
    await _send({'type': 'START'});
  }

  Future<void> _send(Map<String, String> fields, {Utterance? utt}) async {
    final id = _sessionId;
    if (id == null) return;
    _set(() {
      awaiting = false;
      if (fields['type'] != 'START') mode = Mode.thinking;
    });
    try {
      final f = {...fields, if (utt?.latencyMs != null) 'latencyMs': '${utt!.latencyMs}'};
      final r = await api.event(id, f, audio: utt?.file);
      if (r.heard != null && r.heard!.isNotEmpty) _set(() => heard = r.heard!);
      correct = r.correctCount;
      await _run(r.actions);
    } catch (e) {
      // Network trouble: let the caregiver retry the same turn instead of losing the call.
      _set(() {
        notice = 'Connection problem: ${e.toString()}. Try again.';
        mode = Mode.listening;
        awaiting = true;
      });
    } finally {
      try {
        if (utt != null && await utt.file.exists()) await utt.file.delete();
      } catch (_) {}
    }
  }

  Future<void> _run(List<ClientAction> actions) async {
    for (final a in actions) {
      if (_disposed) return;
      if (_userEnded && (a.type == 'speak' || a.type == 'listen' || a.type == 'show_item')) continue;
      switch (a.type) {
        case 'speak':
          _set(() {
            mode = Mode.speaking;
            caption = a.json['text'] as String;
          });
          await voice.speak(a.json['text'] as String, a.json['lang'] as String);
        case 'show_item':
          _set(() {
            emoji = a.json['emoji'] as String?;
            itemLabel = a.json['label'] as String?;
            index = a.json['index'] as int;
            total = a.json['total'] as int;
            heard = '';
          });
        case 'listen':
          _set(() {
            mode = Mode.listening;
            awaiting = true;
          });
          if (!demoMode) _listenLive(a.json['timeoutSec'] as int);
        case 'show_red_flag':
          _set(() => screen = CallScreenState.redFlag);
        case 'end_session':
          _set(() {
            correct = a.json['correctCount'] as int;
            mode = Mode.idle;
            awaiting = false;
            if (screen != CallScreenState.redFlag && a.json['status'] != 'red_flag') screen = CallScreenState.done;
            if (a.json['status'] == 'red_flag') screen = CallScreenState.redFlag;
          });
      }
    }
  }

  Future<void> _listenLive(int timeoutSec) async {
    final utt = await _listener.listen(timeoutSec, onSpeechStart: () => _set(() => heard = '(listening…)'));
    if (_userEnded || _disposed || !awaiting) return;
    if (utt == null) {
      _set(() => heard = '(silence)');
      await _send({'type': 'SILENCE_TIMEOUT'});
    } else {
      await _send({'type': 'SPEECH'}, utt: utt);
    }
  }

  Future<void> demo(String action) async {
    if (_busy || !awaiting) return;
    _busy = true;
    try {
      await _send({'type': 'DEMO', 'demoAction': action});
    } finally {
      _busy = false;
    }
  }

  /// Retry button after a network error while live: listen again.
  void retryListen() {
    if (!demoMode && awaiting) _listenLive(10);
  }

  Future<void> endCall() async {
    _userEnded = true;
    await voice.stop();
    await _listener.cancel();
    await _send({'type': 'USER_END_BUTTON'});
    if (screen == CallScreenState.live) _set(() => screen = CallScreenState.done);
  }

  @override
  void dispose() {
    _disposed = true;
    voice.dispose();
    _listener.dispose();
    super.dispose();
  }
}
