require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { startFollowUpReminderWorker } = require("./services/followUpReminderWorker");

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  await connectDB();
  startFollowUpReminderWorker();

  app.listen(PORT, () => {
    console.log(`Server run  on port ${PORT}`);
  });
};

startServer();