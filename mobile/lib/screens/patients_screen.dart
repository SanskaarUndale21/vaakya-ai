import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import 'call_screen.dart';
import 'login_screen.dart';

class PatientsScreen extends StatefulWidget {
  const PatientsScreen({super.key, required this.api});
  final Api api;

  @override
  State<PatientsScreen> createState() => _PatientsScreenState();
}

class _PatientsScreenState extends State<PatientsScreen> {
  late Future<List<Patient>> _future = widget.api.patients();

  Future<void> _logout() async {
    await widget.api.logout();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => LoginScreen(api: widget.api)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Who is practising?', style: TextStyle(fontWeight: FontWeight.w600)),
        actions: [TextButton(onPressed: _logout, child: const Text('Log out'))],
      ),
      body: FutureBuilder<List<Patient>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
          if (snap.hasError) {
            final err = snap.error;
            if (err is ApiException && err.status == 401) {
              WidgetsBinding.instance.addPostFrameCallback((_) => _logout());
            }
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text('Could not load patients.\n${snap.error}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 18)),
                  const SizedBox(height: 16),
                  FilledButton(onPressed: () => setState(() => _future = widget.api.patients()), child: const Text('Try again')),
                ]),
              ),
            );
          }
          final patients = snap.data!;
          if (patients.isEmpty) return const Center(child: Text('No patients yet. Add one on the dashboard.'));
          return RefreshIndicator(
            onRefresh: () async {
              setState(() => _future = widget.api.patients());
              await _future;
            },
            child: ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: patients.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, i) {
                final p = patients[i];
                return Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => CallScreen(api: widget.api, patient: p))),
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Row(children: [
                        CircleAvatar(
                          radius: 32,
                          backgroundColor: VTheme.teal.withValues(alpha: 0.12),
                          child: Text(p.name[0], style: const TextStyle(fontSize: 28, color: VTheme.teal, fontWeight: FontWeight.bold)),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(p.name, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w600)),
                            Text('${p.age} · speaks ${langLabel[p.preferredLanguage] ?? p.preferredLanguage}', style: const TextStyle(fontSize: 18, color: Colors.black54)),
                          ]),
                        ),
                        const Icon(Icons.call, color: VTheme.green, size: 36),
                      ]),
                    ),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
