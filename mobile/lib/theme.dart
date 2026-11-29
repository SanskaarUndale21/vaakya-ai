import 'package:material_ui/material_ui.dart';

/// Calm and warm: deep teal on warm off-white, large type (spec 11).
class VTheme {
  static const teal = Color(0xFF1F5F5B);
  static const background = Color(0xFFFBF8F2);
  static const red = Color(0xFFC62828);
  static const green = Color(0xFF2E7D32);

  static ThemeData get light {
    final scheme = ColorScheme.fromSeed(seedColor: teal, primary: teal, surface: background);
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: background,
      useMaterial3: true,
      appBarTheme: const AppBarTheme(backgroundColor: background, foregroundColor: teal, elevation: 0),
      inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56), textStyle: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
      ),
    );
  }
}

const langLabel = {'kn': 'Kannada', 'hi': 'Hindi', 'mr': 'Marathi', 'en': 'English'};
