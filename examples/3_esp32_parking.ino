// Ultrasonic: VCC->VIN, GND->GND, TRIG->G5, ECHO->G18
// Buzzer: + -> G19, - -> GND
#define TRIG 5
#define ECHO 18
#define BUZZER 19

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
}

float readDistance() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long duration = pulseIn(ECHO, HIGH);
  return duration * 0.0343 / 2;
}

void loop() {
  float cm = readDistance();
  Serial.print("Distance: ");
  Serial.println(cm);
  digitalWrite(BUZZER, cm < 20 ? HIGH : LOW);
  delay(300);
}
