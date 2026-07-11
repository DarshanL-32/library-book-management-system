require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const Book = require("./models/Book");
const Member = require("./models/Member");
const Issue = require("./models/Issue");
const Admin = require("./models/Admin");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log("MongoDB connected successfully");

    const adminExists = await Admin.findOne({ email: process.env.ADMIN_EMAIL });
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
      await Admin.create({
        email: process.env.ADMIN_EMAIL,
        password: hashedPassword
      });
      console.log("Default admin created");
    }
  })
  .catch((error) => console.log("MongoDB connection error:", error.message));

function authenticateToken(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) return res.status(401).json({ message: "Please login first" });

  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(403).json({ message: "Invalid login session" });
  }
}

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email });

    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: admin._id, email: admin.email },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({ token, name: admin.name });
  } catch {
    res.status(500).json({ message: "Login failed" });
  }
});

app.get("/api/dashboard", authenticateToken, async (req, res) => {
  try {
    const totalBooks = await Book.countDocuments();
    const totalMembers = await Member.countDocuments();
    const issuedBooks = await Issue.countDocuments({ status: "Issued" });
    const overdueBooks = await Issue.countDocuments({
      status: "Issued",
      dueDate: { $lt: new Date() }
    });

    const result = await Book.aggregate([
      { $group: { _id: null, total: { $sum: "$availableQuantity" } } }
    ]);

    res.json({
      totalBooks,
      totalMembers,
      issuedBooks,
      overdueBooks,
      availableBooks: result[0]?.total || 0
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.get("/api/books", authenticateToken, async (req, res) => {
  const search = req.query.search || "";
  const books = await Book.find({
    $or: [
      { title: { $regex: search, $options: "i" } },
      { author: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } }
    ]
  }).sort({ createdAt: -1 });

  res.json(books);
});

app.post("/api/books", authenticateToken, async (req, res) => {
  try {
    const { title, author, category, isbn, coverImage, quantity } = req.body;

    const book = await Book.create({
      title, author, category, isbn, coverImage,
      quantity,
      availableQuantity: quantity
    });

    res.status(201).json(book);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put("/api/books/:id", authenticateToken, async (req, res) => {
  try {
    const oldBook = await Book.findById(req.params.id);
    if (!oldBook) return res.status(404).json({ message: "Book not found" });

    const issuedCount = oldBook.quantity - oldBook.availableQuantity;
    const newQuantity = Number(req.body.quantity);

    if (newQuantity < issuedCount) {
      return res.status(400).json({
        message: `Quantity cannot be below currently issued books (${issuedCount})`
      });
    }

    req.body.availableQuantity = newQuantity - issuedCount;

    const book = await Book.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    res.json(book);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.delete("/api/books/:id", authenticateToken, async (req, res) => {
  const activeIssue = await Issue.findOne({ book: req.params.id, status: "Issued" });

  if (activeIssue) {
    return res.status(400).json({
      message: "This book cannot be deleted because it is currently issued"
    });
  }

  await Book.findByIdAndDelete(req.params.id);
  res.json({ message: "Book deleted successfully" });
});

app.get("/api/members", authenticateToken, async (req, res) => {
  const members = await Member.find().sort({ createdAt: -1 });
  res.json(members);
});

app.post("/api/members", authenticateToken, async (req, res) => {
  try {
    const member = await Member.create(req.body);
    res.status(201).json(member);
  } catch (error) {
    res.status(400).json({ message: "Email already exists or details are invalid" });
  }
});

app.delete("/api/members/:id", authenticateToken, async (req, res) => {
  const activeIssue = await Issue.findOne({ member: req.params.id, status: "Issued" });

  if (activeIssue) {
    return res.status(400).json({
      message: "Member cannot be deleted because they have an issued book"
    });
  }

  await Member.findByIdAndDelete(req.params.id);
  res.json({ message: "Member deleted successfully" });
});

app.get("/api/issues", authenticateToken, async (req, res) => {
  const issues = await Issue.find()
    .populate("book", "title author coverImage")
    .populate("member", "name email")
    .sort({ createdAt: -1 });

  res.json(issues);
});

app.post("/api/issues", authenticateToken, async (req, res) => {
  try {
    const { bookId, memberId, dueDate } = req.body;
    const book = await Book.findById(bookId);

    if (!book || book.availableQuantity < 1) {
      return res.status(400).json({ message: "Book is not available" });
    }

    const issue = await Issue.create({ book: bookId, member: memberId, dueDate });
    book.availableQuantity -= 1;
    await book.save();

    res.status(201).json(issue);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put("/api/issues/:id/return", authenticateToken, async (req, res) => {
  const issue = await Issue.findById(req.params.id);

  if (!issue || issue.status === "Returned") {
    return res.status(400).json({ message: "Invalid issue record" });
  }

  const today = new Date();
  const dueDate = new Date(issue.dueDate);
  const overdueDays = Math.max(0, Math.ceil((today - dueDate) / 86400000));

  issue.status = "Returned";
  issue.returnDate = today;
  issue.fine = overdueDays * 5;
  await issue.save();

  await Book.findByIdAndUpdate(issue.book, { $inc: { availableQuantity: 1 } });

  res.json({ message: "Book returned successfully", fine: issue.fine });
});

app.get("/api/issues/report", authenticateToken, async (req, res) => {
  const issues = await Issue.find()
    .populate("book", "title")
    .populate("member", "name email");

  const rows = [
    ["Book", "Member", "Email", "Issue Date", "Due Date", "Status", "Fine"],
    ...issues.map((item) => [
      item.book?.title || "",
      item.member?.name || "",
      item.member?.email || "",
      new Date(item.issueDate).toLocaleDateString(),
      new Date(item.dueDate).toLocaleDateString(),
      item.status,
      item.fine
    ])
  ];

  const csv = rows.map((row) => row.map((value) => `"${value}"`).join(",")).join("\n");

  res.header("Content-Type", "text/csv");
  res.attachment("library-issued-books-report.csv");
  res.send(csv);
});

app.get("/{*path}", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});