# Anitha Technologies & Services - IoT Hackathon Virtual Lab

## Test on your laptop (Node 18+)
    npm run dev          -> http://localhost:3000
    Admin password: admin123    Judge password: judge123   (local only)
    npm test             -> simulator tests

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
   | JUDGE_PASSWORD      | password shared with judges |
   | EVENT_CODE          | optional: only people with this code can register |

   A free Supabase project can pause when unused. Open it and test the site before the event.
4. Redeploy.

Check Vercel's plan terms: the free Hobby plan is meant for non-commercial use.

## Event day
- Teams: Register (batch, team lead, room) > pick a project > add parts > wire > upload .ino > Run > Submit.
- Submit unlocks only after a code upload and a successful run of the current design and code.
- Saving a draft after submitting changes the status back to draft until submitted again.
- Judges: Admin/Judge login with their own name > Check design > Run > score (4 x 25). Scores are averaged.
- Admin only: close/open submissions, reset a team password.

## What the simulator can and cannot do
It is a behaviour simulator, not a chip emulator and not a real compiler.
- Supported: common Arduino C++ (variables, arrays, functions, if/for/while/switch, String), Serial,
  digital/analog I/O, PWM, tone, millis, pulseIn, DHT, Servo, LiquidCrystal, LiquidCrystal_I2C,
  Adafruit_SSD1306 (text only), NewPing (ping_cm), WiFi (connect calls are faked).
- Not supported: struct/class/enum, pointers, interrupts, Blynk, ThingSpeak, web servers, MQTT, GPS, GSM, camera.
- Code that runs here can still fail to compile in the Arduino IDE.
- Electrical behaviour is simplified: no resistor values, current limits or damage. Relay modules are active LOW.
- "Simulation passed" is reported by the student's browser, so judges should always press Run themselves.

## Adding parts or projects
Edit public/js/parts.js (PARTS and PROJECTS). A new simple sensor is usually one line.

## Wiring for the sample sketches
See the comments at the top of each file in examples/.
