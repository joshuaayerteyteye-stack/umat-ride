const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve PWA manifest and main web app
app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.sendFile(path.join(__dirname, 'manifest.json'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

let onlineDrivers = [];
let currentRide = null;
let chatMessages = [];

// Server-side GH₵ fare calculator
app.post('/api/estimate-fare', (req, res) => {
  const { distanceKm, rideType } = req.body || {};
  const rates = {
    pragia:  { base: 5,  perKm: 2.5 },
    shared:  { base: 6,  perKm: 3.0 },
    comfort: { base: 10, perKm: 5.5 },
    van:     { base: 18, perKm: 7.5 }
  };
  const tier = rates[rideType] || rates.comfort;
  const dist = Number(distanceKm) || 3.2;
  const fare = Number((tier.base + dist * tier.perKm).toFixed(2));
  res.json({ currency: 'GHS', fare });
});

// Sync live state to Student & Driver views
app.get('/api/state', (req, res) => {
  res.json({ onlineDrivers, currentRide, chatMessages });
});

// 1. Driver goes online in Tarkwa
app.post('/api/driver-online', (req, res) => {
  const { driverId, name } = req.body || {};
  const id = driverId || `DRV-${Date.now().toString().slice(-4)}`;
  const existing = onlineDrivers.find(d => d.driverId === id);

  if (existing) {
    existing.name = name || existing.name;
    existing.available = true;
  } else {
    onlineDrivers.push({
      driverId: id,
      name: name || 'Kwame Mensah • Yellow Pragia (WR-4421-24)',
      available: true
    });
  }
  res.json({ ok: true, onlineDrivers });
});

// 2. UMaT Student requests a ride
app.post('/api/request-ride', (req, res) => {
  const { pickup, destination, rideType, fare } = req.body || {};
  currentRide = {
    rideId: `UMAT-${Date.now().toString().slice(-5)}`,
    pickup: pickup || 'UMaT Main Gate',
    destination: destination || 'Tarkwa Main Station',
    rideType: rideType || 'pragia',
    fare: Number(fare) || 13.00,
    status: 'SEARCHING',
    assignedDriver: null
  };
  chatMessages = [];
  res.json({ ok: true, currentRide });
});

// 3. Driver accepts incoming ride
app.post('/api/accept-ride', (req, res) => {
  const { driverId } = req.body || {};
  if (!currentRide || onlineDrivers.length === 0) {
    return res.status(400).json({ error: 'No active ride or online driver' });
  }
  const driver = onlineDrivers.find(d => d.driverId === driverId) || onlineDrivers[0];
  currentRide.status = 'DRIVER_ASSIGNED';
  currentRide.assignedDriver = driver;
  driver.available = false;
  res.json({ ok: true, currentRide, driver });
});

// 4. Complete trip
app.post('/api/complete-ride', (req, res) => {
  if (!currentRide) {
    return res.status(400).json({ error: 'No active ride' });
  }
  currentRide.status = 'COMPLETED';
  if (currentRide.assignedDriver) {
    const drv = onlineDrivers.find(d => d.driverId === currentRide.assignedDriver.driverId);
    if (drv) drv.available = true;
  }
  res.json({ ok: true, currentRide });
});

// 5. Live in-app chat
app.post('/api/chat', (req, res) => {
  const { sender, message } = req.body || {};
  if (message && message.trim()) {
    chatMessages.push({
      sender: sender || 'User',
      message: message.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  }
  res.json({ ok: true, chatMessages });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`UMaT Ride PWA server running on port ${PORT}`));
