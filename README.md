# Anitha Technologies & Services - IoT Hackathon Virtual Lab

## Test on your laptop (Node 18+)
    npm run dev          -> http://localhost:3000
    Admin password: admin123   (local only)
    npm test             -> simulator and account tests

## Deploy on Vercel
1. Unzip, push the folder to a GitHub repository, then Vercel > Add New > Project > Import.
   Framework preset: Other. No build command.
2. Create a project at supabase.com. Open **SQL Editor**, paste all of `supabase-setup.sql` and click **Run**.
3. In Vercel > Settings > Environment Variables add:
   | Name                | Value |
   |---------------------|-------|
   | SUPABASE_URL        | your Supabase project URL, https://xxxx.supabase.co |
   | SUPABASE_SECRET_KEY | Supabase secret key (sb_secret_...). Never put it in GitHub or the browser |
   | SESSION_SECRET      | any long random text, 16+ characters |
   | ADMIN_PASSWORD      | your admin password |
   | EVENT_CODE          | optional: only people with this code can register |

   A free Supabase project can pause when unused. Open it and test the site before the event.
4. Redeploy.

Check Vercel's plan terms: the free Hobby plan is meant for non-commercial use.

## Event day
- Admin: open **Admin**, enter ADMIN_PASSWORD. Approve, block, reset or delete team and judge accounts.
- Teams: Register team > wait for admin approval > Team login > pick a project > wire > upload .ino > Run > Submit.
- Judges: Judge login > Request an account > wait for approval > log in > Check design > Run > score (4 x 25).
- Deleting a team also deletes its projects and scores. Deleting a judge deletes the scores that judge gave.
- Block keeps the account and data but stops access.
- Submit unlocks only after a code upload and a successful run of the current design and code.
- Teams registered before approval was added show as Not approved; approve them once.
- JUDGE_PASSWORD is no longer used and can be removed from Vercel.

## What the simulator can and cannot do
It is a behaviour simulator, not a chip emulator and not a real compiler.
- Supported: common Arduino C++ (variables, arrays, functions, if/for/while/switch, String), Serial,
  digital/analog I/O, PWM, tone, millis, pulseIn, DHT, Servo, LiquidCrystal, LiquidCrystal_I2C,
  Adafruit_SSD1306 (text only), NewPing (ping_cm), WiFi (connect calls are faked).
- Not supported: struct/class/enum, pointers, Blynk, ThingSpeak, web servers, MQTT, GSM, camera.
- Code that runs here can still fail to compile in the Arduino IDE.
- Electrical behaviour is simplified: no resistor values, current limits or damage. Relay modules are active LOW.
- "Simulation passed" is reported by the student's browser, so judges should always press Run themselves.

## Sensor support in code
Change readings under the circuit at any time. Code can be up to 1 MB.
| Sensor | Use in the sketch |
|---|---|
| DHT11 / DHT22 | DHT |
| DS18B20 | OneWire + DallasTemperature (getTempCByIndex) |
| BMP280 / MLX90614 | Adafruit_BMP280 / Adafruit_MLX90614 |
| MPU6050 | MPU6050: getAccelerationX.. (i2cdevlib) or getAccX, getAngleX (MPU6050_light). Not Adafruit_MPU6050 |
| ADXL345 | Adafruit_ADXL345_Unified getX/getY/getZ. Not sensors_event_t |
| MAX30102 | MAX30105 getIR + checkForBeat. PulseOximeter getSpO2 is a simulator shortcut: that real library is for MAX30100 |
| NEO-6M GPS | SoftwareSerial or Serial2 + TinyGPSPlus |
| HX711 | HX711 (the simulated cell gives 420 counts per gram) |
| R307 | Adafruit_Fingerprint: getImage, image2Tz, fingerSearch |
| RC522 | MFRC522 (power from 3.3V) |
| TCS3200 | pulseIn on OUT, select colour with S2/S3 (values are simulated) |
| YF-S201 | attachInterrupt or pulseIn |
| Others | analogRead / digitalRead (voltages are approximate, not calibrated) |

Flex and FSR are modelled as ready-made modules (VCC, GND, OUT); on real hardware they need a resistor divider.

## Adding parts or projects
Edit public/js/parts.js (PARTS and PROJECTS). A new simple sensor is usually one line.

## Wiring for the sample sketches
See the comments at the top of each file in examples/.

## Sensor effects
Each sensor shows a live picture of what it senses (distance, flame, rain, smoke, light and so on).
It changes as you move the sliders. Tap the picture on a detection sensor (IR, PIR, touch, etc.) to switch it on or off.
If the device has "reduce motion" turned on, the pictures stay still.

## Fan and pump with relay and external supply
Select the **External Supply** part to choose 5, 6, 9 or 12 V. Sample code: `examples/5_uno_fan_pump_relay.ino`.

| From | To |
| --- | --- |
| Relay VCC, GND | UNO 5V, GND |
| Relay IN1, IN2 | UNO D7, D8 |
| Supply + | Relay COM1 and COM2 |
| Relay NO1 | Fan + |
| Relay NO2 | Pump + |
| Fan -, Pump - | Supply - |
| DHT11 VCC, DATA, GND | UNO 5V, D2, GND |
| Soil VCC, AO, GND | UNO 5V, A0, GND |

## ThingSpeak and Blynk
On ESP32 and NodeMCU, a running sketch really sends data. Requests go through the lab server, which reaches only ThingSpeak and Blynk.
Supported: `HTTPClient`, `WiFiClient`, `ThingSpeak` library, `Blynk.virtualWrite`, `BLYNK_WRITE`, `BlynkTimer`.
Not supported: other websites, MQTT, web servers on the board.
A "Data sent to the cloud" box under the Serial monitor shows each result. ThingSpeak free accounts accept one update per 15 seconds.
The Blynk library is imitated with Blynk's web API, so the device shows as offline in Blynk although values update.
Samples: `examples/6_esp32_dht11_thingspeak.ino`, `examples/7_esp32_blynk.ino`.

## Boards
Arduino: UNO, UNO R4 Minima, UNO R4 WiFi, Nano, Nano Every, Nano 33 IoT, Nano ESP32, Mega 2560, Due, Leonardo, Micro, Pro Mini, MKR WiFi 1010.
ESP: ESP32 DevKit V1, DevKitC, ESP32-CAM, S2, S3, C3, C6, NodeMCU ESP8266, Wemos D1 Mini.
The lab imitates pin behaviour and the supported libraries; it does not emulate each chip. The ESP32-CAM camera, UNO R4 LED matrix and
board-specific libraries (WiFiS3, WiFiNINA, esp_camera) are not simulated. Pin layouts are simplified and may not match a board's physical order.

## Wiring
**Wire shape** above the canvas switches all wires between 90° bends (default), 45° bends, straight and curved.
Wires follow the parts when dragged but do not route around other parts; move parts apart for a cleaner drawing.
**VCC / GND Extension** (under Basics): connect board 5V or 3V3 to VCCIN and GND to GNDIN, then power up to 8 sensors from the VCC and GND pairs.
One extension carries one voltage, so use a second one for another voltage.
