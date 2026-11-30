import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Thrown for any non-2xx response, carrying the server's structured message.
class ApiException implements Exception {
  ApiException(this.status, this.message);
  final int status;
  final String message;
  @override
  String toString() => message;
}

class Patient {
  Patient({
    required this.id,
    required this.name,
    required this.age,
    required this.preferredLanguage,
    required this.knownLanguages,
    this.caregiverName,
    this.caregiverPhone,
  });

  factory Patient.fromJson(Map<String, dynamic> j) => Patient(
        id: j['id'] as String,
        name: j['name'] as String,
        age: j['age'] as int,
        preferredLanguage: j['preferredLanguage'] as String,
        knownLanguages: (jsonDecode(j['knownLanguages'] as String) as List).cast<String>(),
        caregiverName: j['caregiverName'] as String?,
        caregiverPhone: j['caregiverPhone'] as String?,
      );

  final String id;
  final String name;
  final int age;
  final String preferredLanguage;
  final List<String> knownLanguages;
  final String? caregiverName;
  final String? caregiverPhone;

  String get firstName => name.split(RegExp(r'\s+')).first;
}

class SessionStart {
  SessionStart({required this.sessionId, required this.stt, required this.tts, required this.notices});
  final String sessionId;
  final String stt;
  final String tts;
  final List<String> notices;
  bool get demoMode => stt == 'mock';
}

/// One instruction from the server-run session engine.
class ClientAction {
  ClientAction(this.json);
  final Map<String, dynamic> json;
  String get type => json['type'] as String;
}

class EventResult {
  EventResult({required this.actions, required this.heard, required this.phase, required this.correctCount});
  final List<ClientAction> actions;
  final String? heard;
  final String phase;
  final int correctCount;
}

/// Talks to the Vaakya.ai Next.js backend. Auth is the same signed token the
/// web uses, sent as a Bearer header. Keys for speech/LLM providers never reach the phone.
class Api {
  Api._(this._prefs);

  static const defaultBaseUrl = 'http://10.0.2.2:3000'; // Android emulator -> host machine
  final SharedPreferences _prefs;
  final _client = http.Client();

  static Future<Api> load() async => Api._(await SharedPreferences.getInstance());

  String get baseUrl => _prefs.getString('baseUrl') ?? defaultBaseUrl;
  String? get token => _prefs.getString('token');
  String? get therapistName => _prefs.getString('therapistName');
  bool get loggedIn => token != null;

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Uri _u(String path) => Uri.parse('${baseUrl.replaceAll(RegExp(r'/+$'), '')}$path');

  Future<dynamic> _decode(http.Response res) async {
    final body = res.body.isEmpty ? null : jsonDecode(res.body);
    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    final msg = (body is Map && body['error'] is Map) ? body['error']['message'] as String? : null;
    if (res.statusCode == 401) await logout();
    throw ApiException(res.statusCode, msg ?? 'Server error (${res.statusCode})');
  }

  Future<void> login(String baseUrl, String email, String password) async {
    await _prefs.setString('baseUrl', baseUrl.trim());
    final res = await _client
        .post(_u('/api/auth/login'), headers: {'Content-Type': 'application/json'}, body: jsonEncode({'email': email.trim(), 'password': password}))
        .timeout(const Duration(seconds: 15));
    final j = await _decode(res) as Map<String, dynamic>;
    await _prefs.setString('token', j['token'] as String);
    await _prefs.setString('therapistName', j['name'] as String);
  }

  Future<void> logout() async {
    await _prefs.remove('token');
    await _prefs.remove('therapistName');
  }

  Future<List<Patient>> patients() async {
    final res = await _client.get(_u('/api/patients'), headers: _headers).timeout(const Duration(seconds: 15));
    final j = await _decode(res) as Map<String, dynamic>;
    return (j['patients'] as List).map((p) => Patient.fromJson(p as Map<String, dynamic>)).toList();
  }

  Future<SessionStart> startSession(String patientId) async {
    final res = await _client
        .post(_u('/api/sessions'), headers: _headers, body: jsonEncode({'patientId': patientId, 'serverEngine': true}))
        .timeout(const Duration(seconds: 20));
    final j = await _decode(res) as Map<String, dynamic>;
    final p = j['providers'] as Map<String, dynamic>;
    return SessionStart(
      sessionId: j['sessionId'] as String,
      stt: p['stt'] as String,
      tts: p['tts'] as String,
      notices: (p['notices'] as List).cast<String>(),
    );
  }

  /// Send one engine event, optionally with a recorded utterance.
  Future<EventResult> event(String sessionId, Map<String, String> fields, {File? audio}) async {
    final req = http.MultipartRequest('POST', _u('/api/sessions/$sessionId/events'));
    if (token != null) req.headers['Authorization'] = 'Bearer $token';
    req.fields.addAll(fields);
    if (audio != null) {
      req.files.add(await http.MultipartFile.fromPath('audio', audio.path, filename: 'turn.wav'));
    }
    final streamed = await _client.send(req).timeout(const Duration(seconds: 30));
    final j = await _decode(await http.Response.fromStream(streamed)) as Map<String, dynamic>;
    return EventResult(
      actions: (j['actions'] as List).map((a) => ClientAction(a as Map<String, dynamic>)).toList(),
      heard: j['heard'] as String?,
      phase: j['phase'] as String,
      correctCount: j['correctCount'] as int,
    );
  }

  /// Server TTS audio bytes, or null when the server says to use on-device speech.
  Future<Uint8List?> tts(String text, String lang) async {
    final res = await _client
        .post(_u('/api/tts'), headers: _headers, body: jsonEncode({'text': text, 'lang': lang}))
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) return null;
    if ((res.headers['content-type'] ?? '').startsWith('audio/')) return res.bodyBytes;
    return null;
  }
}
