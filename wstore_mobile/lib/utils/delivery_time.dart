/// Per-product estimated delivery time. The API stores whole minutes
/// (`deliveryTimeMinutes`, null for no estimate); the form edits an amount and a unit.
/// Same rules as utils/deliveryTime.js on the server.
class DeliveryTime {
  DeliveryTime._();

  static const int maxMinutes = 30 * 24 * 60; // 30 days

  /// Unit name -> minutes, in the order the form lists them.
  static const Map<String, int> units = {'minutes': 1, 'hours': 60, 'days': 1440};

  static const Map<String, String> unitLabels = {'minutes': 'Minutes', 'hours': 'Hours', 'days': 'Days'};

  /// Stored minutes -> (amount, unit), in the largest unit that divides evenly.
  static (String, String) toForm(dynamic minutes) {
    final m = minutes is int ? minutes : int.tryParse('${minutes ?? ''}');
    if (m == null || m <= 0) return ('', 'hours');
    if (m % 1440 == 0) return ('${m ~/ 1440}', 'days');
    if (m % 60 == 0) return ('${m ~/ 60}', 'hours');
    return ('$m', 'minutes');
  }

  /// Form values -> minutes as a string for the API ('' clears the estimate),
  /// or throws [FormatException] with a message for the admin.
  static String fromForm(String amount, String unit) {
    final text = amount.trim();
    if (text.isEmpty) return '';
    final value = int.tryParse(text);
    if (value == null || value <= 0) {
      throw const FormatException('Delivery time must be a whole number above 0');
    }
    final minutes = value * (units[unit] ?? 60);
    if (minutes > maxMinutes) {
      throw const FormatException('Delivery time can be at most 30 days');
    }
    return '$minutes';
  }
}
