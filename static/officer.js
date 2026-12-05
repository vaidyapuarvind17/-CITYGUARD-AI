function escapeHTML(value) {
    return String(value ?? "Not available").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

async function loadOfficerReports() {
    const response = await fetch("/api/reports");
    const reports = await response.json();

    const container = document.getElementById("officerReports");

    document.getElementById("officerTotal").textContent = reports.length;

    document.getElementById("officerPending").textContent =
        reports.filter(r => r.status !== "Resolved").length;

    document.getElementById("officerResolved").textContent =
        reports.filter(r => r.status === "Resolved").length;

    container.innerHTML = "";

    if (reports.length === 0) {
        container.textContent = "No complaints received yet.";
        return;
    }

    reports.forEach(report => {
        const card = document.createElement("div");
        card.className = "card";

        let mapUrl;

        if (report.latitude && report.longitude) {
            mapUrl = `https://www.google.com/maps?q=${encodeURIComponent(report.latitude)},${encodeURIComponent(report.longitude)}`;
        } else {
            mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(report.location || "")}`;
        }

        card.innerHTML = `
            <h3>${escapeHTML(report.complaint_id)}</h3>

            <img
                src="/uploads/${encodeURIComponent(report.image)}"
                alt="Complaint photo"
                width="200"
                style="border-radius:10px;"
            >

            <p><strong>Location:</strong>
                ${escapeHTML(report.location)}
            </p>

            <p>
                <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">
                    📍 View on Google Maps
                </a>
            </p>

            <p><strong>Issue:</strong> ${escapeHTML(report.issue_type)}</p>

            <p><strong>Severity:</strong> ${escapeHTML(report.severity)}</p>

            <p><strong>Status:</strong> ${escapeHTML(report.status)}</p>

            <select id="status-${report.id}">
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
            </select>

            <button onclick="updateStatus(${report.id})">
                Update Status
            </button>
        `;

        container.appendChild(card);

        document.getElementById(`status-${report.id}`).value =
            report.status;
    });
}

async function updateStatus(id) {
    const status = document.getElementById(`status-${id}`).value;

    const response = await fetch(`/api/reports/${id}/status`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({status})
    });

    if (response.ok) {
        alert("Complaint status updated!");
        loadOfficerReports();
    } else {
        alert("Status update failed.");
    }
}

loadOfficerReports();
document.getElementById("resetDemoButton").addEventListener("click", async function () {

    const confirmReset = confirm(
        "Are you sure? This will permanently delete all demo complaints and uploaded photos."
    );

    if (!confirmReset) return;

    const response = await fetch("/api/reset-demo", {
        method: "POST"
    });

    const result = await response.json();

    if (response.ok) {
        alert("Demo reset successful! Total reports are now zero.");
        loadOfficerReports();
    } else {
        alert(result.error || "Reset failed.");
    }
});