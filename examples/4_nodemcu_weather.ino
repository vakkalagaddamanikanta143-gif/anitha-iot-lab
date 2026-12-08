// DHT11: VCC->3V3, GND->GND, DATA->D4
// OLED: VCC->3V3, GND->GND, SCL->D1, SDA->D2
#include <DHT.h>
#include <Adafruit_SSD1306.h>
DHT dht(D4, DHT11);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  dht.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) { Serial.println("Sensor error"); delay(1000); return; }
  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("WEATHER STATION");
  display.print("Temp: "); display.println(t, 1);
  display.print("Hum : "); display.println(h, 0);
  display.display();
  Serial.println(String(t) + "," + String(h));
  delay(1000);
}
