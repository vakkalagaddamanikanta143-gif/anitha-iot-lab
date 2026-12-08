// Fan and water pump with a 2-channel relay and an external supply (relays are active LOW)
#include <DHT.h>

DHT dht(2, DHT11);
const int FAN_RELAY = 7;
const int PUMP_RELAY = 8;
const int SOIL = A0;

void setup() {
  Serial.begin(9600);
  dht.begin();
  pinMode(FAN_RELAY, OUTPUT);
  pinMode(PUMP_RELAY, OUTPUT);
  digitalWrite(FAN_RELAY, HIGH);   // off
  digitalWrite(PUMP_RELAY, HIGH);  // off
}

void loop() {
  float temp = dht.readTemperature();
  int soil = analogRead(SOIL);     // higher value means drier soil

  bool fanOn = temp > 32;
  bool pumpOn = soil > 600;
  digitalWrite(FAN_RELAY, fanOn ? LOW : HIGH);
  digitalWrite(PUMP_RELAY, pumpOn ? LOW : HIGH);

  Serial.print("Temp: ");
  Serial.print(temp);
  Serial.print("  Soil: ");
  Serial.print(soil);
  Serial.print("  Fan: ");
  Serial.print(fanOn ? "ON" : "OFF");
  Serial.print("  Pump: ");
  Serial.println(pumpOn ? "ON" : "OFF");
  delay(500);
}
