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
    Optional touchless switch: an IR proximity module (the kind used on line follower robots)
    with VCC to 5V, GND to GND and its digital output (D0 or OUT) to pin 3. A hand, a finger or
    a cheek moving close to it counts as a press. Most modules pull OUT low when they see
    something; if yours does the opposite, set IR_ACTIVE_LOW to 0. Turn the blue trimmer on the
    module to set the distance. Pin 2 and pin 3 work together: either one presses the switch.
    The built-in LED lights while the switch is held; for a bigger light on camera, add an LED
    (long leg) through a 220 to 330 ohm resistor to pin 13, short leg to GND.

  Wiring, sensor mode (set USE_SENSOR to 1):
    an analog sensor on A0, for example a muscle sensor (EMG) on a cheek or eyebrow, a pressure
    sensor in a sip-and-puff tube, or a flex sensor. The switch closes when the reading rises
    above SENSOR_ON and opens again below SENSOR_OFF (the gap stops flicker). Open the Serial
    Plotter with DEBUG_SENSOR set to 1 to pick the two levels for your sensor.
*/

#define USE_SENSOR 0     // 0: button on SWITCH_PIN, 1: analog sensor on SENSOR_PIN
#define DEBUG_SENSOR 0   // 1: also print raw sensor readings (Planchette ignores them)

#define IR_ACTIVE_LOW 1   // 1: the IR module's OUT goes low when it sees something

const uint8_t SWITCH_PIN = 2;
const uint8_t IR_PIN = 3;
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
  bool button = digitalRead(SWITCH_PIN) == LOW;  // closed to GND = pressed
  bool ir = digitalRead(IR_PIN) == (IR_ACTIVE_LOW ? LOW : HIGH);
#if !IR_ACTIVE_LOW
  // With nothing on pin 3 the pull-up reads HIGH, which would mean "pressed" here: ignore it
  // until the module has been seen low at least once.
  static bool irSeen = false;
  if (!ir) irSeen = true;
  ir = ir && irSeen;
#endif
  return button || ir;
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(SWITCH_PIN, INPUT_PULLUP);
  pinMode(IR_PIN, INPUT_PULLUP);  // nothing wired: reads HIGH, which is "not pressed"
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
