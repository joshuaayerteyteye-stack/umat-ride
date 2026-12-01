const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

let activeDriver = null;
let currentRide = null;
let chatMessages = [];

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

app.get('/api/state', (req, res) => {
  res.json({ activeDriver, currentRide, chatMessages });
});

app.post('/api/driver-online', (req, res) => {
  const { name } = req.body || {};
  activeDriver = {
    driverId: 'DRV-UMAT-01',
    name: name || 'Kwame Mensah • Yellow Pragia (WR-4421-24)',
    available: true
  };
  res.json({ ok: true, activeDriver });
});

app.post('/api/request-ride', (req, res) => {
  const { pickup, destination, rideType, fare } = req.body || {};
  currentRide = {
    rideId: `UMAT-${Date.now().toString().slice(-5)}`,
    pickup: pickup || 'UMaT Main Gate',
    destination: destination || 'Tarkwa Main Station',
    rideType: rideType || 'pragia',
    fare: Number(fare) || 13.00,
    status: 'SEARCHING'
  };
  chatMessages = [];
  res.json({ ok: true, currentRide });
});

app.post('/api/accept-ride', (req, res) => {
  if (!currentRide || !activeDriver) {
    return res.status(400).json({ error: 'No active ride or online driver' });
  }
  currentRide.status = 'DRIVER_ASSIGNED';
  activeDriver.available = false;
  res.json({ ok: true, currentRide, activeDriver });
});

app.post('/api/complete-ride', (req, res) => {
  if (!currentRide) {
    return res.status(400).json({ error: 'No active ride' });
  }
  currentRide.status = 'COMPLETED';
  if (activeDriver) activeDriver.available = true;
  res.json({ ok: true, currentRide });
});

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
app.listen(PORT, () => console.log(`UMaT Ride HTTP server running on port ${PORT}`));
