const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Active drivers around UMaT & Tarkwa (Supports 4 drivers)
let drivers = [
  { id: 'DRV-1', name: 'Kwame Mensah', car: 'Toyota Corolla • WR 4120-21', status: 'available', lat: 5.2985, lng: -1.9990, area: 'UMaT Main Gate' },
  { id: 'DRV-2', name: 'Kofi Boateng', car: 'Hyundai Elantra • WR 8832-20', status: 'available', lat: 5.3025, lng: -1.9910, area: 'KT Hall / Cyanide' },
  { id: 'DRV-3', name: 'Yaw Osei', car: 'Kia Morning • WR 1094-22', status: 'available', lat: 5.3060, lng: -1.9865, area: 'Tarkwa Station' },
  { id: 'DRV-4', name: 'Esi Nyarko', car: 'Toyota Vitz • WR 5521-23', status: 'available', lat: 5.2950, lng: -1.9955, area: 'Akyempim / Tamso' }
];

let activeRides = {};

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Send current driver locations immediately on connect
  socket.emit('driversUpdate', drivers);

  // Student requests a ride
  socket.on('requestRide', (rideData) => {
    const { studentName, phone, pickup, destination } = rideData;

    // Find first available driver
    const assignedDriver = drivers.find((d) => d.status === 'available');

    if (!assignedDriver) {
      socket.emit('rideError', { message: 'All UMaT Ride drivers are currently busy. Try again shortly.' });
      return;
    }

    // Mark driver busy
    assignedDriver.status = 'busy';

    const rideTicket = {
      rideId: 'UMAT-' + Math.floor(1000 + Math.random() * 9000),
      studentId: socket.id,
      studentName,
      phone,
      pickup,
      destination,
      driver: assignedDriver,
      timestamp: new Date().toLocaleTimeString()
    };

    activeRides[rideTicket.rideId] = rideTicket;

    // Notify student and broadcast updated driver availability
    socket.emit('rideMatched', rideTicket);
    io.emit('driversUpdate', drivers);
    io.emit('newRideBroadcast', rideTicket);
  });

  // Complete or cancel ride to free up the driver
  socket.on('completeRide', ({ rideId }) => {
    const ride = activeRides[rideId];
    if (ride) {
      const driver = drivers.find((d) => d.id === ride.driver.id);
      if (driver) driver.status = 'available';
      delete activeRides[rideId];
      io.emit('driversUpdate', drivers);
    }
  });

  // Driver live GPS update (for real driver mode)
  socket.on('driverLocation', ({ driverId, lat, lng }) => {
    const driver = drivers.find((d) => d.id === driverId);
    if (driver) {
      driver.lat = lat;
      driver.lng = lng;
      io.emit('driversUpdate', drivers);
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

// Subtle live movement simulation for available drivers around Tarkwa
setInterval(() => {
  drivers.forEach((driver) => {
    if (driver.status === 'available') {
      driver.lat += (Math.random() - 0.5) * 0.0006;
      driver.lng += (Math.random() - 0.5) * 0.0006;
    }
  });
  io.emit('driversUpdate', drivers);
}, 4000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`UMaT Ride server running on port ${PORT}`);
});
