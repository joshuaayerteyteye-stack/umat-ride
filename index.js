const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve the UMaT Ride web interface
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// In-memory store for Tarkwa drivers, active rides, and messages
const activeDrivers = new Map();
const activeRides = new Map();
const chatMessages = [];

// Server-side GH₵ fare calculator
app.post('/api/estimate-fare', (req, res) => {
  const { distanceKm, rideType } = req.body;
  const rates = {
    pragia:  { base: 5,  perKm: 2.5 },
    shared:  { base: 6,  perKm: 3.0 },
    comfort: { base: 10, perKm: 5.5 },
    van:     { base: 18, perKm: 7.5 }
  };
  const tier = rates[rideType] || rates.comfort;
  const fare = Number((tier.base + (Number(distanceKm) || 3) * tier.perKm).toFixed(2));
  res.json({ currency: 'GHS', fare });
});

// 1. Driver goes online in Tarkwa
app.post('/api/driver-online', (req, res) => {
  const { driverId, name } = req.body;
  const driver = {
    driverId,
    name: name || 'Kwame Mensah • Yellow Pragia (WR-4421-24)',
    available: true,
    updatedAt: Date.now()
  };
  activeDrivers.set(driverId, driver);
  res.json({ ok: true, driver });
});

// 2. UMaT Student requests a ride
app.post('/api/request-ride', (req, res) => {
  const { studentId, pickup, destination, rideType, fare } = req.body;
  const rideId = `UMAT-${Date.now().toString().slice(-5)}`;
  const ride = {
    rideId,
    studentId: studentId || 'STU-UMAT-01',
    pickup,
    destination,
    rideType,
    fare,
    status: 'SEARCHING',
    driver: null,
    createdAt: Date.now()
  };
  activeRides.set(rideId, ride);
  res.json({ ok: true, ride });
});

// 3. Driver accepts the ride
app.post('/api/accept-ride', (req, res) => {
  const { rideId, driverId } = req.body;
  const ride = activeRides.get(rideId);
  const driver = activeDrivers.get(driverId);

  if (!ride || ride.status !== 'SEARCHING') {
    return res.status(400).json({ ok: false, error: 'Ride not available' });
  }

  const assignedDriver = driver || { driverId, name: 'Tarkwa Partner Driver' };
  assignedDriver.available = false;

  ride.status = 'DRIVER_ASSIGNED';
  ride.driver = assignedDriver;
  res.json({ ok: true, ride });
});

// 4. Complete Ride
app.post('/api/complete-ride', (req, res) => {
  const { rideId, driverId } = req.body;
  const ride = activeRides.get(rideId);
  const driver = activeDrivers.get(driverId);

  if (ride) ride.status = 'COMPLETED';
  if (driver) driver.available = true;
  res.json({ ok: true, ride });
});

// 5. In-App Chat
app.post('/api/chat', (req, res) => {
  const { rideId, sender, message } = req.body;
  if (!rideId || !message) return res.status(400).json({ ok: false });
  const entry = { id: Date.now() + Math.random(), rideId, sender, message, timestamp: Date.now() };
  chatMessages.push(entry);
  res.json({ ok: true, entry });
});

// 6. Real-time State Sync Endpoint (Replaces Socket.IO for 100% reliability on Render)
app.get('/api/state', (req, res) => {
  const ridesList = Array.from(activeRides.values());
  const latestRide = ridesList.length > 0 ? ridesList[ridesList.length - 1] : null;
  const driversList = Array.from(activeDrivers.values());
  const rideChats = latestRide ? chatMessages.filter(m => m.rideId === latestRide.rideId) : [];

  res.json({
    ok: true,
    serverTime: Date.now(),
    drivers: driversList,
    latestRide,
    chats: rideChats
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`UMaT Ride server running on port ${PORT}`));
