import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../call_controller.dart';
import '../theme.dart';

/// Caregiver holds the phone next to the patient. Big picture, big buttons,
/// minimum 28 px text, 80 px tall controls (spec 11.6).
class CallScreen extends StatefulWidget {
  const CallScreen({super.key, required this.api, required this.patient});
  final Api api;
  final Patient patient;

  @override
  State<CallScreen> createState() => _CallScreenState();
}

const _demoButtons = [
  ('yes', 'Say yes', null),
  ('no', 'Say no', null),
  ('correct_kn', 'Say correct (Kannada)', null),
  ('correct_hi', 'Say correct (Hindi)', null),
  ('partial', 'Say partial', null),
  ('related', 'Say related word', null),
  ('silent', 'Stay silent', null),
  ('unclear', 'Unclear (noise)', null),
  ('caregiver', 'Caregiver answers', null),
  ('tired', "I'm tired", Colors.orange),
  ('medical', 'Ask medical question', Colors.orange),
  ('emergency', 'Emergency', VTheme.red),
];

class _CallScreenState extends State<CallScreen> {
  late final CallController c = CallController(widget.api, widget.patient);

  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: c,
      builder: (context, _) {
        if (c.screen == CallScreenState.redFlag) return _RedFlag(patient: widget.patient);
        return PopScope(
          canPop: c.screen != CallScreenState.live,
          child: Scaffold(
            appBar: AppBar(
              automaticallyImplyLeading: c.screen != CallScreenState.live,
              title: Text(c.screen == CallScreenState.live ? (c.demoMode ? 'Demo mode' : 'Practice call') : widget.patient.name),
            ),
            body: SafeArea(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (c.notice != null)
                      Container(
                        margin: const EdgeInsets.only(bottom: 12),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.amber.shade50, border: Border.all(color: Colors.amber.shade300), borderRadius: BorderRadius.circular(12)),
                        child: Text(c.notice!, style: const TextStyle(fontSize: 16)),
                      ),
                    Expanded(child: _body()),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _bigButton(String label, Color color, VoidCallback? onTap, {IconData? icon}) => SizedBox(
        height: 88,
        child: FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: color, textStyle: const TextStyle(fontSize: 30, fontWeight: FontWeight.w600), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24))),
          onPressed: onTap,
          icon: icon == null ? const SizedBox.shrink() : Icon(icon, size: 36),
          label: Text(label),
        ),
      );

  Widget _body() {
    switch (c.screen) {
      case CallScreenState.pre:
      case CallScreenState.starting:
        return Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text("Today's practice for", textAlign: TextAlign.center, style: TextStyle(fontSize: 22, color: Colors.black54)),
          Text(widget.patient.name, textAlign: TextAlign.center, style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w600)),
          const SizedBox(height: 48),
          _bigButton(c.screen == CallScreenState.starting ? 'Connecting…' : 'Start practice', VTheme.green, c.screen == CallScreenState.starting ? null : c.start, icon: Icons.call),
          const SizedBox(height: 16),
          const Text('Hold the phone close to the patient.', textAlign: TextAlign.center, style: TextStyle(fontSize: 18, color: Colors.black54)),
        ]);
      case CallScreenState.micDenied:
        return Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Icon(Icons.mic_off, size: 80, color: VTheme.red),
          const Text('Microphone is blocked', textAlign: TextAlign.center, style: TextStyle(fontSize: 32, fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          const Text('Open Settings, allow Vaakya to use the microphone, then come back.', textAlign: TextAlign.center, style: TextStyle(fontSize: 20)),
          const SizedBox(height: 24),
          _bigButton('Try again', VTheme.teal, () => c.start()),
          const SizedBox(height: 12),
          OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(72)), onPressed: c.useDemoInstead, child: const Text('Use demo controls instead', style: TextStyle(fontSize: 20))),
        ]);
      case CallScreenState.error:
        return Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('Could not start the call', textAlign: TextAlign.center, style: TextStyle(fontSize: 32, fontWeight: FontWeight.w600)),
          const SizedBox(height: 24),
          _bigButton('Try again', VTheme.teal, () => c.start()),
        ]);
      case CallScreenState.done:
        return Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('🌼', textAlign: TextAlign.center, style: TextStyle(fontSize: 96)),
          const Text('Well done!', textAlign: TextAlign.center, style: TextStyle(fontSize: 44, fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          Text('Practice saved. ${c.correct} ${c.correct == 1 ? 'word' : 'words'} named correctly.', textAlign: TextAlign.center, style: const TextStyle(fontSize: 28)),
          const SizedBox(height: 40),
          _bigButton('Close', VTheme.teal, () => Navigator.of(context).pop()),
        ]);
      case CallScreenState.live:
      case CallScreenState.redFlag:
        return _live();
    }
  }

  Widget _live() {
    final ringColor = switch (c.mode) {
      Mode.speaking => VTheme.teal,
      Mode.listening => VTheme.green,
      Mode.thinking => Colors.amber,
      Mode.idle => Colors.black12,
    };
    final status = switch (c.mode) {
      Mode.speaking => 'Vaakya is speaking',
      Mode.listening => 'Listening…',
      Mode.thinking => 'Checking…',
      Mode.idle => '',
    };
    return ListView(children: [
      if (c.total > 0)
        Semantics(
          label: 'Item ${c.index + 1} of ${c.total}',
          child: Wrap(
            alignment: WrapAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: List.generate(c.total, (i) {
              final color = i < c.index ? VTheme.teal : (i == c.index && c.emoji != null ? Colors.amber : Colors.black12);
              return Container(width: 12, height: 12, decoration: BoxDecoration(color: color, shape: BoxShape.circle));
            }),
          ),
        ),
      const SizedBox(height: 8),
      Text(c.emoji != null ? 'Item ${c.index + 1} of ${c.total}' : 'Hello', textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, color: Colors.black54)),
      const SizedBox(height: 16),
      Center(
        child: _PulseRing(
          color: ringColor,
          pulsing: c.mode == Mode.speaking || c.mode == Mode.thinking,
          child: Semantics(label: c.itemLabel ?? 'Vaakya', child: Text(c.emoji ?? '🙏', style: const TextStyle(fontSize: 140))),
        ),
      ),
      const SizedBox(height: 12),
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        if (c.mode == Mode.listening) const Icon(Icons.mic, color: VTheme.green, size: 28),
        Text(status, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500)),
      ]),
      const SizedBox(height: 8),
      Text(c.caption, textAlign: TextAlign.center, style: const TextStyle(fontSize: 28, height: 1.3)),
      const SizedBox(height: 8),
      if (c.heard.isNotEmpty) Text('Heard: “${c.heard}”', textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, color: Colors.black54)),
      const SizedBox(height: 20),
      _bigButton('End', VTheme.red, c.endCall, icon: Icons.call_end),
      if (c.demoMode) ...[
        const SizedBox(height: 20),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('Demo controls', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
              Text(c.awaiting ? 'Pick what the patient says.' : 'Wait for Vaakya to finish speaking.', style: const TextStyle(color: Colors.black54)),
              const SizedBox(height: 8),
              GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: 2,
                childAspectRatio: 3.2,
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                children: [
                  for (final (id, label, color) in _demoButtons)
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(foregroundColor: color, side: BorderSide(color: color ?? Colors.black26), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                      onPressed: c.awaiting ? () => c.demo(id) : null,
                      child: Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14)),
                    ),
                ],
              ),
            ]),
          ),
        ),
      ],
    ]);
  }
}

class _PulseRing extends StatefulWidget {
  const _PulseRing({required this.color, required this.pulsing, required this.child});
  final Color color;
  final bool pulsing;
  final Widget child;

  @override
  State<_PulseRing> createState() => _PulseRingState();
}

class _PulseRingState extends State<_PulseRing> with SingleTickerProviderStateMixin {
  late final _anim = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));

  @override
  void didUpdateWidget(covariant _PulseRing old) {
    super.didUpdateWidget(old);
    // Respect "reduce motion": no pulsing animation when the OS asks for it.
    final reduce = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (widget.pulsing && !reduce) {
      if (!_anim.isAnimating) _anim.repeat(reverse: true);
    } else {
      _anim.stop();
      _anim.value = 1;
    }
  }

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _anim,
      builder: (context, child) => Container(
        width: 250,
        height: 250,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: widget.color.withValues(alpha: widget.pulsing ? 0.4 + 0.6 * _anim.value : 1), width: 10),
        ),
        child: child,
      ),
      child: widget.child,
    );
  }
}

class _RedFlag extends StatelessWidget {
  const _RedFlag({required this.patient});
  final Patient patient;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: VTheme.red,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Icon(Icons.warning_amber_rounded, color: Colors.white, size: 96),
            const Text('Call 108', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 52, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            Text('Practice has stopped. If ${patient.firstName} is not well, call an ambulance now.',
                textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 28, height: 1.3)),
            const SizedBox(height: 32),
            SizedBox(
              height: 96,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: VTheme.red, textStyle: const TextStyle(fontSize: 38, fontWeight: FontWeight.bold)),
                onPressed: () => launchUrl(Uri.parse('tel:108')),
                icon: const Icon(Icons.call, size: 40),
                label: const Text('Call 108'),
              ),
            ),
            if (patient.caregiverPhone != null) ...[
              const SizedBox(height: 20),
              TextButton(
                onPressed: () => launchUrl(Uri.parse('tel:${patient.caregiverPhone!.replaceAll(' ', '')}')),
                child: Text('${patient.caregiverName ?? 'Caregiver'}: ${patient.caregiverPhone}',
                    style: const TextStyle(color: Colors.white, fontSize: 24, decoration: TextDecoration.underline, decorationColor: Colors.white)),
              ),
            ],
            const SizedBox(height: 20),
            TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Back', style: TextStyle(color: Colors.white70, fontSize: 18))),
          ]),
        ),
      ),
    );
  }
}
