// Soil: VCC->5V, GND->GND, AO->A0
// Relay: VCC->5V, GND->GND, IN->D7   (active LOW)
// Supply + -> Relay COM, Relay NO -> Pump +, Pump - -> Supply -
// LCD I2C: VCC->5V, GND->GND, SDA->A4, SCL->A5
#include <LiquidCrystal_I2C.h>
#define RELAY 7
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  pinMode(RELAY, OUTPUT);
  digitalWrite(RELAY, HIGH);
  lcd.init();
  lcd.backlight();
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(A0);
  int moisture = map(raw, 1023, 0, 0, 100);
  bool dry = moisture < 40;
  digitalWrite(RELAY, dry ? LOW : HIGH);
  lcd.setCursor(0, 0);
  lcd.print("Moisture: " + String(moisture) + "%  ");
  lcd.setCursor(0, 1);
  lcd.print(dry ? "Pump ON " : "Pump OFF");
  Serial.println(moisture);
  delay(500);
}
