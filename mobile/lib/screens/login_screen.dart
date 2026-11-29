import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import 'patients_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api});
  final Api api;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  late final _server = TextEditingController(text: widget.api.baseUrl);
  final _email = TextEditingController(text: 'demo@vaakya.ai');
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.login(_server.text, _email.text, _password.text);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => PatientsScreen(api: widget.api)));
    } catch (e) {
      setState(() => _error = e is ApiException ? e.message : 'Could not reach the server at ${_server.text}. Check the address and Wi-Fi.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text('🗣️', textAlign: TextAlign.center, style: TextStyle(fontSize: 48)),
                    const SizedBox(height: 8),
                    const Text('Vaakya.ai', textAlign: TextAlign.center, style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: VTheme.teal)),
                    const Text('Daily speech practice, in their own language.', textAlign: TextAlign.center),
                    const SizedBox(height: 32),
                    TextField(
                      controller: _server,
                      keyboardType: TextInputType.url,
                      decoration: const InputDecoration(labelText: 'Server address', helperText: 'Emulator: http://10.0.2.2:3000 · Phone: http://<computer IP>:3000'),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.username],
                      decoration: const InputDecoration(labelText: 'Email'),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _password,
                      obscureText: true,
                      autofillHints: const [AutofillHints.password],
                      decoration: const InputDecoration(labelText: 'Password'),
                      onSubmitted: (_) => _submit(),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: const TextStyle(color: VTheme.red)),
                    ],
                    const SizedBox(height: 24),
                    FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? 'Logging in…' : 'Log in')),
                    const SizedBox(height: 16),
                    const Text('Demo login: demo@vaakya.ai / vaakya123', textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: Colors.black54)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
