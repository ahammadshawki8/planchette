/*
  Planchette hardware switch

  Turns an Arduino into a one-switch input for Planchette. Works with any board that has a USB
  serial port (Uno, Nano, Leonardo, Mega, ESP32, Raspberry Pi Pico with the Arduino core).

  It sends one line over USB serial at 115200 baud whenever the switch changes:
    D  the switch closed (pressed)
    U  the switch opened (released)
  In Planchette: Settings, Hardware switch, Connect Arduino (Chrome or Edge on a computer).

  Wiring, button mode (default):
    a push button, foot pedal or accessibility switch between pin 2 and GND.
    No resistor needed: the internal pull-up is used.
    The built-in LED lights while the switch is held.

  Wiring, sensor mode (set USE_SENSOR to 1):
    an analog sensor on A0, for example a muscle sensor (EMG) on a cheek or eyebrow, a pressure
    sensor in a sip-and-puff tube, or a flex sensor. The switch closes when the reading rises
    above SENSOR_ON and opens again below SENSOR_OFF (the gap stops flicker). Open the Serial
    Plotter with DEBUG_SENSOR set to 1 to pick the two levels for your sensor.
*/

#define USE_SENSOR 0     // 0: button on SWITCH_PIN, 1: analog sensor on SENSOR_PIN
#define DEBUG_SENSOR 0   // 1: also print raw sensor readings (Planchette ignores them)

const uint8_t SWITCH_PIN = 2;
const uint8_t SENSOR_PIN = A0;
const int SENSOR_ON = 600;   // 0..1023
const int SENSOR_OFF = 450;  // below SENSOR_ON
const unsigned long DEBOUNCE_MS = 15;

bool pressed = false;
bool lastRaw = false;
unsigned long changedAt = 0;

bool readRaw() {
#if USE_SENSOR
  int level = analogRead(SENSOR_PIN);
#if DEBUG_SENSOR
  Serial.print("# ");
  Serial.println(level);
#endif
  return pressed ? level > SENSOR_OFF : level > SENSOR_ON;
#else
  return digitalRead(SWITCH_PIN) == LOW;  // closed to GND = pressed
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(SWITCH_PIN, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("# Planchette switch ready");
}

void loop() {
  bool raw = readRaw();
  unsigned long now = millis();
  if (raw != lastRaw) {
    lastRaw = raw;
    changedAt = now;
  }
  // Report a change only once it has held steady for DEBOUNCE_MS.
  if (raw != pressed && now - changedAt >= DEBOUNCE_MS) {
    pressed = raw;
    Serial.println(pressed ? "D" : "U");
    digitalWrite(LED_BUILTIN, pressed ? HIGH : LOW);
  }
  delay(2);
}
