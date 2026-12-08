#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

#define DHTPIN 4
#define DHTTYPE DHT11

const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* API_KEY   = "YOUR_WRITE_API_KEY";

const unsigned long SEND_EVERY = 20000;   // ThingSpeak free limit is 15 s

DHT dht(DHTPIN, DHTTYPE);
unsigned long lastSend = 0;

void connectWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected" : " failed");
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  WiFi.mode(WIFI_STA);
  connectWiFi();
}

void loop() {
  if (lastSend != 0 && millis() - lastSend < SEND_EVERY) return;
  lastSend = millis();

  float h = dht.readHumidity();
  float t = dht.readTemperature();
  if (isnan(h) || isnan(t)) {
    Serial.println("DHT11 read failed. Check wiring.");
    return;
  }
  Serial.printf("Temperature: %.1f C   Humidity: %.1f %%\n", t, h);

  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = String("http://api.thingspeak.com/update?api_key=") + API_KEY +
               "&field1=" + String(t, 1) + "&field2=" + String(h, 1);
  http.begin(url);
  int code = http.GET();
  String reply = code > 0 ? http.getString() : "";
  http.end();

  if (code == 200 && reply != "0") Serial.println("Sent. Entry number: " + reply);
  else Serial.println("Send failed. HTTP code: " + String(code) + " reply: " + reply);
}
