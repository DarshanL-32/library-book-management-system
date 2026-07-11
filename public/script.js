const apiUrl = "/api";
let token = localStorage.getItem("libraryToken");
let currentBooks = [];

const loginPage = document.getElementById("loginPage");
const app = document.getElementById("app");
const toast = document.getElementById("toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  };
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, options);

  if (response.status === 401 || response.status === 403) {
    logout();
    throw new Error("Your session has expired. Please login again.");
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong");
  }

  return data;
}

function showApp() {
  loginPage.classList.add("hidden");
  app.classList.remove("hidden");

  document.getElementById("adminName").textContent =
    localStorage.getItem("libraryAdminName") || "Library Admin";

  loadDashboard();
}

function logout() {
  localStorage.removeItem("libraryToken");
  localStorage.removeItem("libraryAdminName");
  token = null;

  app.classList.add("hidden");
  loginPage.classList.remove("hidden");
}

document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const message = document.getElementById("loginMessage");
  message.textContent = "";

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    const data = await apiRequest(`${apiUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    token = data.token;
    localStorage.setItem("libraryToken", data.token);
    localStorage.setItem("libraryAdminName", data.name);

    showApp();
    showToast("Login successful");
  } catch (error) {
    message.textContent = error.message;
  }
});

document.getElementById("logoutBtn").addEventListener("click", logout);

const sectionInfo = {
  dashboard: ["Dashboard", "Overview of your library"],
  books: ["Book Management", "Add, update, search and manage library books"],
  members: ["Member Management", "Register and manage library members"],
  issue: ["Issue a Book", "Assign an available book to a registered member"],
  returns: ["Returns & Fines", "Track issued books, returns and overdue fines"]
};

function goToSection(sectionId) {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.section === sectionId);
  });

  document.querySelectorAll(".page-section").forEach((section) => {
    section.classList.toggle("active-section", section.id === sectionId);
  });

  document.getElementById("pageTitle").textContent = sectionInfo[sectionId][0];
  document.getElementById("pageSubtitle").textContent = sectionInfo[sectionId][1];

  if (sectionId === "dashboard") loadDashboard();
  if (sectionId === "books") loadBooks();
  if (sectionId === "members") loadMembers();
  if (sectionId === "issue") loadIssueOptions();
  if (sectionId === "returns") loadIssues();
}

window.goToSection = goToSection;

document.querySelectorAll(".nav-btn").forEach((button) => {
  button.addEventListener("click", () => goToSection(button.dataset.section));
});

async function loadDashboard() {
  try {
    const data = await apiRequest(`${apiUrl}/dashboard`, {
      headers: authHeaders()
    });

    document.getElementById("totalBooks").textContent = data.totalBooks;
    document.getElementById("availableBooks").textContent = data.availableBooks;
    document.getElementById("issuedBooks").textContent = data.issuedBooks;
    document.getElementById("overdueBooks").textContent = data.overdueBooks;
    document.getElementById("totalMembers").textContent = data.totalMembers;

    const books = await apiRequest(`${apiUrl}/books`, {
      headers: authHeaders()
    });

    const recentBooks = document.getElementById("recentBooks");
    recentBooks.innerHTML = "";

    if (books.length === 0) {
      recentBooks.innerHTML = "<p>No books added yet. Add your first book from Book Management.</p>";
      return;
    }

    books.slice(0, 5).forEach((book) => {
      const image = book.coverImage
        ? `<img class="book-cover" src="${book.coverImage}" alt="${escapeHtml(book.title)} cover" onerror="this.replaceWith(createPlaceholder())">`
        : `<div class="book-cover-placeholder">📘</div>`;

      recentBooks.innerHTML += `
        <article class="book-card">
          ${image}
          <div class="book-card-info">
            <h4 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h4>
            <p>${escapeHtml(book.author)}</p>
            <p>${book.availableQuantity} of ${book.quantity} available</p>
          </div>
        </article>
      `;
    });
  } catch (error) {
    console.log(error.message);
  }
}

function createPlaceholder() {
  const element = document.createElement("div");
  element.className = "book-cover-placeholder";
  element.textContent = "📘";
  return element;
}

window.createPlaceholder = createPlaceholder;

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadBooks(search = "") {
  try {
    currentBooks = await apiRequest(`${apiUrl}/books?search=${encodeURIComponent(search)}`, {
      headers: authHeaders()
    });

    const booksTable = document.getElementById("booksTable");
    booksTable.innerHTML = "";

    if (currentBooks.length === 0) {
      booksTable.innerHTML = `<tr><td colspan="6">No books found.</td></tr>`;
      return;
    }

    currentBooks.forEach((book) => {
      const cover = book.coverImage
        ? `<img class="mini-cover" src="${book.coverImage}" alt="Cover" onerror="this.src=''">`
        : `<div class="mini-cover">📘</div>`;

      booksTable.innerHTML += `
        <tr>
          <td>
            <div class="book-cell">
              ${cover}
              <div><strong>${escapeHtml(book.title)}</strong><small>${escapeHtml(book.author)}</small></div>
            </div>
          </td>
          <td>${escapeHtml(book.category)}</td>
          <td>${escapeHtml(book.isbn || "-")}</td>
          <td>${book.quantity}</td>
          <td>${book.availableQuantity}</td>
          <td>
            <button class="action-btn edit-btn" onclick="openEditBook('${book._id}')">Edit</button>
            <button class="action-btn delete-btn" onclick="deleteBook('${book._id}')">Delete</button>
          </td>
        </tr>
      `;
    });
  } catch (error) {
    showToast(error.message);
  }
}

document.getElementById("searchBook").addEventListener("input", (event) => {
  loadBooks(event.target.value);
});

function openModal(id) {
  document.getElementById(id).classList.add("show");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("show");
}

document.getElementById("openBookModal").addEventListener("click", () => {
  document.getElementById("bookForm").reset();
  document.getElementById("editBookId").value = "";
  document.getElementById("bookModalTitle").textContent = "Add New Book";
  openModal("bookModal");
});

document.getElementById("openMemberModal").addEventListener("click", () => {
  document.getElementById("memberForm").reset();
  openModal("memberModal");
});

document.querySelectorAll(".close-modal").forEach((button) => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});

document.querySelectorAll(".modal").forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal(modal.id);
  });
});

function openEditBook(id) {
  const book = currentBooks.find((item) => item._id === id);
  if (!book) return;

  document.getElementById("editBookId").value = book._id;
  document.getElementById("bookTitle").value = book.title;
  document.getElementById("bookAuthor").value = book.author;
  document.getElementById("bookCategory").value = book.category;
  document.getElementById("bookIsbn").value = book.isbn || "";
  document.getElementById("bookCover").value = book.coverImage || "";
  document.getElementById("bookQuantity").value = book.quantity;
  document.getElementById("bookModalTitle").textContent = "Edit Book";

  openModal("bookModal");
}

window.openEditBook = openEditBook;

document.getElementById("bookForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const id = document.getElementById("editBookId").value;
  const bookData = {
    title: document.getElementById("bookTitle").value.trim(),
    author: document.getElementById("bookAuthor").value.trim(),
    category: document.getElementById("bookCategory").value.trim(),
    isbn: document.getElementById("bookIsbn").value.trim(),
    coverImage: document.getElementById("bookCover").value.trim(),
    quantity: Number(document.getElementById("bookQuantity").value)
  };

  try {
    await apiRequest(`${apiUrl}/books${id ? `/${id}` : ""}`, {
      method: id ? "PUT" : "POST",
      headers: authHeaders(),
      body: JSON.stringify(bookData)
    });

    closeModal("bookModal");
    showToast(id ? "Book updated successfully" : "Book added successfully");
    loadBooks();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
});

async function deleteBook(id) {
  if (!confirm("Delete this book?")) return;

  try {
    await apiRequest(`${apiUrl}/books/${id}`, {
      method: "DELETE",
      headers: authHeaders()
    });

    showToast("Book deleted successfully");
    loadBooks();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
}

window.deleteBook = deleteBook;

async function loadMembers() {
  try {
    const members = await apiRequest(`${apiUrl}/members`, {
      headers: authHeaders()
    });

    const membersTable = document.getElementById("membersTable");
    membersTable.innerHTML = "";

    if (members.length === 0) {
      membersTable.innerHTML = `<tr><td colspan="5">No members added yet.</td></tr>`;
      return;
    }

    members.forEach((member) => {
      membersTable.innerHTML += `
        <tr>
          <td><div class="member-cell"><strong>${escapeHtml(member.name)}</strong></div></td>
          <td>${escapeHtml(member.email)}</td>
          <td>${escapeHtml(member.phone)}</td>
          <td>${escapeHtml(member.department || "General")}</td>
          <td><button class="action-btn delete-btn" onclick="deleteMember('${member._id}')">Delete</button></td>
        </tr>
      `;
    });
  } catch (error) {
    showToast(error.message);
  }
}

document.getElementById("memberForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const memberData = {
    name: document.getElementById("memberName").value.trim(),
    email: document.getElementById("memberEmail").value.trim(),
    phone: document.getElementById("memberPhone").value.trim(),
    department: document.getElementById("memberDepartment").value.trim() || "General"
  };

  try {
    await apiRequest(`${apiUrl}/members`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(memberData)
    });

    closeModal("memberModal");
    showToast("Member added successfully");
    loadMembers();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
});

async function deleteMember(id) {
  if (!confirm("Delete this member?")) return;

  try {
    await apiRequest(`${apiUrl}/members/${id}`, {
      method: "DELETE",
      headers: authHeaders()
    });

    showToast("Member deleted successfully");
    loadMembers();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
}

window.deleteMember = deleteMember;

async function loadIssueOptions() {
  try {
    const [books, members] = await Promise.all([
      apiRequest(`${apiUrl}/books`, { headers: authHeaders() }),
      apiRequest(`${apiUrl}/members`, { headers: authHeaders() })
    ]);

    const bookSelect = document.getElementById("issueBook");
    const memberSelect = document.getElementById("issueMember");

    bookSelect.innerHTML = `<option value="">Choose a book</option>`;
    memberSelect.innerHTML = `<option value="">Choose a member</option>`;

    books.filter((book) => book.availableQuantity > 0).forEach((book) => {
      bookSelect.innerHTML += `<option value="${book._id}">${escapeHtml(book.title)} (${book.availableQuantity} available)</option>`;
    });

    members.forEach((member) => {
      memberSelect.innerHTML += `<option value="${member._id}">${escapeHtml(member.name)} — ${escapeHtml(member.email)}</option>`;
    });

    const defaultDueDate = new Date();
    defaultDueDate.setDate(defaultDueDate.getDate() + 14);
    document.getElementById("dueDate").value = defaultDueDate.toISOString().split("T")[0];
  } catch (error) {
    showToast(error.message);
  }
}

document.getElementById("issueForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await apiRequest(`${apiUrl}/issues`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        bookId: document.getElementById("issueBook").value,
        memberId: document.getElementById("issueMember").value,
        dueDate: document.getElementById("dueDate").value
      })
    });

    showToast("Book issued successfully");
    event.target.reset();
    loadIssueOptions();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
});

function isOverdue(issue) {
  return issue.status === "Issued" && new Date(issue.dueDate) < new Date();
}

async function loadIssues() {
  try {
    const issues = await apiRequest(`${apiUrl}/issues`, {
      headers: authHeaders()
    });

    const issuesTable = document.getElementById("issuesTable");
    issuesTable.innerHTML = "";

    if (issues.length === 0) {
      issuesTable.innerHTML = `<tr><td colspan="7">No issue records found.</td></tr>`;
      return;
    }

    issues.forEach((issue) => {
      const overdue = isOverdue(issue);
      const statusClass = overdue ? "status-overdue" : issue.status === "Issued" ? "status-issued" : "status-returned";
      const statusText = overdue ? "Overdue" : issue.status;

      issuesTable.innerHTML += `
        <tr>
          <td>${escapeHtml(issue.book?.title || "Deleted Book")}</td>
          <td>${escapeHtml(issue.member?.name || "Deleted Member")}<small>${escapeHtml(issue.member?.email || "")}</small></td>
          <td>${new Date(issue.issueDate).toLocaleDateString()}</td>
          <td>${new Date(issue.dueDate).toLocaleDateString()}</td>
          <td><span class="status ${statusClass}">${statusText}</span></td>
          <td>₹${issue.fine || 0}</td>
          <td>
            ${issue.status === "Issued"
              ? `<button class="action-btn return-btn" onclick="returnBook('${issue._id}')">Return</button>`
              : "Completed"}
          </td>
        </tr>
      `;
    });
  } catch (error) {
    showToast(error.message);
  }
}

async function returnBook(id) {
  if (!confirm("Confirm that this book has been returned?")) return;

  try {
    const data = await apiRequest(`${apiUrl}/issues/${id}/return`, {
      method: "PUT",
      headers: authHeaders()
    });

    showToast(`Book returned successfully. Fine: ₹${data.fine}`);
    loadIssues();
    loadDashboard();
  } catch (error) {
    showToast(error.message);
  }
}

window.returnBook = returnBook;

document.getElementById("downloadReport").addEventListener("click", async () => {
  try {
    const response = await fetch(`${apiUrl}/issues/report`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) throw new Error("Unable to download report");

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "library-issued-books-report.csv";
    link.click();
    URL.revokeObjectURL(url);

    showToast("Report downloaded successfully");
  } catch (error) {
    showToast(error.message);
  }
});

if (token) {
  showApp();
}