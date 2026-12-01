const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve the UMaT Ride web interface
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const activeDrivers = new Map();
const activeRides = new Map();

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
  const fare = Number((tier.base + distanceKm * tier.perKm).toFixed(2));
  res.json({ currency: 'GHS', fare });
});

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  // 1. Driver goes online in Tarkwa
  socket.on('driver:online', (driverData) => {
    activeDrivers.set(driverData.driverId, {
      ...driverData,
      socketId: socket.id,
      available: true
    });
    io.emit('drivers:nearby', Array.from(activeDrivers.values()));
  });

  socket.on('driver:location_update', ({ driverId, lat, lng, rideId }) => {
    const driver = activeDrivers.get(driverId);
    if (driver) {
      driver.lat = lat;
      driver.lng = lng;
    }
    if (rideId) {
      io.to(rideId).emit('ride:driver_moved', { lat, lng });
    } else {
      io.emit('drivers:nearby', Array.from(activeDrivers.values()));
    }
  });

  // 2. UMaT Student requests a ride
  socket.on('student:request_ride', (rideRequest) => {
    const rideId = `UMAT-${Date.now()}`;
    const ride = { rideId, ...rideRequest, status: 'SEARCHING' };
    activeRides.set(rideId, ride);

    socket.join(rideId);

    for (const driver of activeDrivers.values()) {
      if (driver.available) {
        io.to(driver.socketId).emit('driver:new_request', ride);
      }
    }
    socket.emit('ride:created', ride);
  });

  // 3. Driver accepts the ride
  socket.on('driver:accept_ride', ({ rideId, driverId }) => {
    const ride = activeRides.get(rideId);
    const driver = activeDrivers.get(driverId);

    if (!ride || ride.status !== 'SEARCHING' || !driver) return;

    ride.status = 'DRIVER_ASSIGNED';
    ride.driverId = driverId;
    driver.available = false;

    socket.join(rideId);
    io.to(rideId).emit('ride:accepted', { ride, driver });
  });

  // 4. Live In-App Chat
  socket.on('ride:chat', ({ rideId, sender, message }) => {
    io.to(rideId).emit('ride:chat_message', { sender, message, timestamp: Date.now() });
  });

  // 5. Complete Ride
  socket.on('driver:complete_ride', ({ rideId, driverId }) => {
    const ride = activeRides.get(rideId);
    const driver = activeDrivers.get(driverId);
    if (ride) ride.status = 'COMPLETED';
    if (driver) driver.available = true;
    io.to(rideId).emit('ride:completed', ride);
  });

  socket.on('disconnect', () => {
    for (const [id, drv] of activeDrivers.entries()) {
      if (drv.socketId === socket.id) activeDrivers.delete(id);
    }
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log(`UMaT Ride server running on port ${PORT}`));
