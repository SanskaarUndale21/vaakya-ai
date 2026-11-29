import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'screens/login_screen.dart';
import 'screens/patients_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final api = await Api.load();
  runApp(VaakyaApp(api: api));
}

class VaakyaApp extends StatelessWidget {
  const VaakyaApp({super.key, required this.api});
  final Api api;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Vaakya.ai',
      debugShowCheckedModeBanner: false,
      theme: VTheme.light,
      home: api.loggedIn ? PatientsScreen(api: api) : LoginScreen(api: api),
    );
  }
}
