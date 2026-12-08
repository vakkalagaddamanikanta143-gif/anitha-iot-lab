// ESP32 + DHT11 + LED with the Blynk IoT app
// Datastreams in your Blynk template: V0 temperature (Double), V1 humidity (Double), V2 LED switch (Integer 0-1)
#define BLYNK_TEMPLATE_ID   "YOUR_TEMPLATE_ID"
#define BLYNK_TEMPLATE_NAME "YOUR_TEMPLATE_NAME"
#define BLYNK_AUTH_TOKEN    "YOUR_AUTH_TOKEN"
#define BLYNK_PRINT Serial

#include <WiFi.h>
#include <BlynkSimpleEsp32.h>
#include <DHT.h>

char ssid[] = "YOUR_WIFI_NAME";
char pass[] = "YOUR_WIFI_PASSWORD";

DHT dht(4, DHT11);
BlynkTimer timer;
const int LED = 2;

BLYNK_WRITE(V2) {
  int state = param.asInt();
  digitalWrite(LED, state);
  Serial.println(state ? "LED ON from app" : "LED OFF from app");
}

void sendSensor() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) {
    Serial.println("DHT11 read failed");
    return;
  }
  Blynk.virtualWrite(V0, t);
  Blynk.virtualWrite(V1, h);
  Serial.printf("T=%.1f H=%.1f\n", t, h);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  dht.begin();
  Blynk.begin(BLYNK_AUTH_TOKEN, ssid, pass);
  timer.setInterval(5000L, sendSensor);
}

void loop() {
  Blynk.run();
  timer.run();
}
