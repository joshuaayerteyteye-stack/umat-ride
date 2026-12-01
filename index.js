const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve PWA manifest and main web app cleanly
app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.sendFile(path.join(__dirname, 'manifest.json'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// In-memory state for Tarkwa drivers, active rides, and chat
let onlineDrivers = [];
let currentRide = null;
let chatMessages = [];

// 1. Server-side GH₵ fare calculator
app.post('/api/estimate-fare', (req, res) => {
  const { distanceKm, rideType } = req.body || {};
  const rates = {
    pragia:  { base: 5,  perKm: 2.5 },
    shared:  { base: 6,  perKm: 3.0 },
    comfort: { base: 10, perKm: 5.5 },
    van:     { base: 18, perKm: 7.5 }
  };
  const tier = rates[rideType] || rates.pragia;
  const dist = Math.max(1.0, Number(distanceKm) || 3.2);
  const fare = Number((tier.base + dist * tier.perKm).toFixed(2));
  res.json({ currency: 'GHS', fare });
});

// 2. Sync live state to Student & Driver views
app.get('/api/state', (req, res) => {
  res.json({
    activeDriver: onlineDrivers[0] || null,
    onlineDrivers,
    currentRide,
    chatMessages
  });
});

// 3. Driver goes online in Tarkwa (supports up to 4 active drivers)
app.post('/api/driver-online', (req, res) => {
  const { driverId, name } = req.body || {};
  const id = driverId || 'DRV-UMAT-01';
  const driverName = (name && name.trim()) || 'Kwame Mensah • Yellow Pragia (WR-4421-24)';
  const existing = onlineDrivers.find(d => d.driverId === id);

  if (existing) {
    existing.name = driverName;
    existing.available = true;
  } else {
    if (onlineDrivers.length >= 4) {
      onlineDrivers.shift();
    }
    onlineDrivers.push({
      driverId: id,
      name: driverName,
      available: true
    });
  }

  res.json({
    ok: true,
    activeDriver: onlineDrivers[0],
    onlineDrivers
  });
});

// 4. UMaT Student requests a ride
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

// 5. Driver accepts incoming ride
app.post('/api/accept-ride', (req, res) => {
  const { driverId } = req.body || {};
  if (!currentRide || onlineDrivers.length === 0) {
    return res.status(400).json({ error: 'No active ride or online driver' });
  }
  const driver = onlineDrivers.find(d => d.driverId === driverId) || onlineDrivers[0];
  currentRide.status = 'DRIVER_ASSIGNED';
  currentRide.assignedDriver = driver;
  driver.available = false;

  res.json({
    ok: true,
    currentRide,
    activeDriver: driver
  });
});

// 6. Complete trip
app.post('/api/complete-ride', (req, res) => {
  if (!currentRide) {
    return res.status(400).json({ error: 'No active ride' });
  }
  currentRide.status = 'COMPLETED';
  if (currentRide.assignedDriver) {
    const drv = onlineDrivers.find(d => d.driverId === currentRide.assignedDriver.driverId);
    if (drv) drv.available = true;
  } else if (onlineDrivers[0]) {
    onlineDrivers[0].available = true;
  }

  res.json({ ok: true, currentRide });
});

// 7. Live in-app chat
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
app.listen(PORT, () => console.log(`UMaT Ride server running on port ${PORT}`));
