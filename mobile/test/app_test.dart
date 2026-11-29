import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vaakya/api.dart';
import 'package:vaakya/main.dart';

void main() {
  testWidgets('shows the login screen when signed out', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final api = await Api.load();
    await tester.pumpWidget(VaakyaApp(api: api));
    expect(find.text('Vaakya.ai'), findsOneWidget);
    expect(find.text('Log in'), findsOneWidget);
    expect(find.text(Api.defaultBaseUrl), findsOneWidget);
  });

  test('parses a patient from the API', () {
    final p = Patient.fromJson({
      'id': 'p1',
      'name': 'Ramesh Patil',
      'age': 64,
      'preferredLanguage': 'kn',
      'knownLanguages': '["kn","hi","mr"]',
      'caregiverName': 'Sunita (daughter)',
      'caregiverPhone': '+91 98450 12345',
    });
    expect(p.firstName, 'Ramesh');
    expect(p.knownLanguages, ['kn', 'hi', 'mr']);
  });
}
