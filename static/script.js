const reportForm = document.getElementById("reportForm");
const issueImage = document.getElementById("issueImage");
const preview = document.getElementById("preview");
const result = document.getElementById("result");
const loading = document.getElementById("loading");

// Preview selected photo
issueImage.addEventListener("change", function () {
    const file = this.files[0];

    if (file) {
        preview.src = URL.createObjectURL(file);
        preview.style.display = "block";
    }
});

// Detect GPS location
function getLocation() {
    if (!navigator.geolocation) {
        alert("Location is not supported by this browser.");
        return;
    }

    navigator.geolocation.getCurrentPosition(
        function (position) {
            document.getElementById("latitude").value =
                position.coords.latitude;

            document.getElementById("longitude").value =
                position.coords.longitude;

            document.getElementById("location").value =
                position.coords.latitude.toFixed(5) + ", " +
                position.coords.longitude.toFixed(5);

            alert("Location detected successfully!");
        },
        function () {
            alert("Location permission denied or unavailable.");
        }
    );
}

// Analyze image with AI
document.getElementById("analyzeButton").addEventListener("click", async function () {

    const image = issueImage.files[0];

    if (!image) {
        alert("Please select a photo first.");
        return;
    }

    loading.style.display = "block";
    result.innerHTML = "";

    const analyzeButton = document.getElementById("analyzeButton");
    const submitButton = document.getElementById("submitReportButton");

    analyzeButton.disabled = true;
    analyzeButton.textContent = "Analyzing...";

    try {
        const formData = new FormData();
        formData.append("image", image);

        const response = await fetch("/api/analyze", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "AI analysis failed.");
        }

        const analysis = data.analysis || {};

        document.getElementById("analysisToken").value = data.analysis_token;

        const safe = (value) => String(value ?? "Not available").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

        result.innerHTML = `
            <div class="card">
                <h2>🤖 AI Analysis Results</h2>
                <p><strong>Issue:</strong> ${safe(analysis.issue_type)}</p>
                <p><strong>Severity:</strong> ${safe(analysis.severity)}</p>
                <p><strong>Description:</strong> ${safe(analysis.description)}</p>
                <p><strong>Suggested Action:</strong> ${safe(analysis.suggested_action)}</p>
                <p><strong>Department:</strong> ${safe(analysis.department)}</p>
                <p><strong>Estimated Resolution:</strong> ${safe(analysis.estimated_resolution)}</p>
            </div>
        `;

        submitButton.style.display = "block";
        submitButton.disabled = false;

    } catch (error) {
        result.textContent = error.message;
    } finally {
        loading.style.display = "none";
        analyzeButton.disabled = false;
        analyzeButton.textContent = "Analyze with AI";
    }
});


// Submit analyzed report
document.getElementById("submitReportButton").addEventListener("click", async function () {

    const token = document.getElementById("analysisToken").value;

    if (!token) {
        alert("Please analyze the photo first.");
        return;
    }

    const formData = new FormData();

    formData.append("analysis_token", token);
    formData.append("location", document.getElementById("location").value);
    formData.append("latitude", document.getElementById("latitude").value);
    formData.append("longitude", document.getElementById("longitude").value);

    const submitButton = document.getElementById("submitReportButton");

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
        const response = await fetch("/api/reports", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Report submission failed.");
        }

        result.innerHTML = `
            <div class="card">
                <h2>✅ Report Submitted Successfully!</h2>
                <p>Complaint ID: <strong>${data.complaint_id}</strong></p>
                <p>${data.message}</p>
            </div>
        `;

        reportForm.reset();
        preview.style.display = "none";
        document.getElementById("analysisToken").value = "";

        submitButton.style.display = "none";
        submitButton.disabled = true;
        loadDashboard();
        loadReports();

    } catch (error) {
        alert(error.message);
        submitButton.disabled = false;
        submitButton.textContent = "Submit Report";
    }
});
// Dashboard statistics
async function loadDashboard() {
    const response = await fetch("/api/stats");
    const data = await response.json();

    document.getElementById("totalReports").textContent = data.total;
    document.getElementById("highReports").textContent = data.high;
    document.getElementById("resolvedReports").textContent = data.resolved;
}

// Recent reports
async function loadReports() {
    const response = await fetch("/api/reports");
    const reports = await response.json();

    const reportList = document.getElementById("reportList");

    if (reports.length === 0) {
        reportList.textContent = "No reports submitted yet.";
        return;
    }

    reportList.innerHTML = reports.map(report => `
        <div class="card">
            <h3>${report.complaint_id}</h3>
            <p>Location: ${report.location || "Not provided"}</p>
            <p>Issue: ${report.issue_type}</p>
            <p>Status: ${report.status}</p>
            <p>Date: ${report.created_at}</p>
        </div>
    `).join("");
}

// Load data when page opens
loadDashboard();
loadReports();

const uploadPhotoButton = document.getElementById("uploadPhotoButton");
const uploadOptions = document.getElementById("uploadOptions");
const importFileButton = document.getElementById("importFileButton");
const takePictureButton = document.getElementById("takePictureButton");
const cameraImage = document.getElementById("cameraImage");

uploadPhotoButton.addEventListener("click", function () {
    uploadOptions.style.display =
        uploadOptions.style.display === "block" ? "none" : "block";
});

importFileButton.addEventListener("click", function () {
    uploadOptions.style.display = "none";
    issueImage.click();
});

// CITYGUARD LIVE CAMERA

const cameraModal = document.getElementById("cameraModal");
const cameraVideo = document.getElementById("cameraVideo");
const cameraCanvas = document.getElementById("cameraCanvas");
const capturePhotoButton = document.getElementById("capturePhotoButton");
const closeCameraButton = document.getElementById("closeCameraButton");

let cameraStream = null;

// Open live camera
takePictureButton.addEventListener("click", async function () {

    uploadOptions.style.display = "none";

    try {

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "environment"
            },
            audio: false
        });

        cameraVideo.srcObject = cameraStream;

        cameraModal.style.display = "flex";

        await cameraVideo.play();

    } catch (error) {

        alert("Unable to open camera. Please check camera permission.");

        console.error(error);

    }

});

// Capture photo
capturePhotoButton.addEventListener("click", function () {

    if (!cameraStream) return;

    cameraCanvas.width = cameraVideo.videoWidth;
    cameraCanvas.height = cameraVideo.videoHeight;

    const context = cameraCanvas.getContext("2d");

    context.drawImage(
        cameraVideo,
        0,
        0,
        cameraCanvas.width,
        cameraCanvas.height
    );

    cameraCanvas.toBlob(function (blob) {

        if (!blob) {
            alert("Unable to capture photo.");
            return;
        }

        const photo = new File(
            [blob],
            "cityguard_photo.jpg",
            { type: "image/jpeg" }
        );

        const transfer = new DataTransfer();

        transfer.items.add(photo);

        issueImage.files = transfer.files;

        issueImage.dispatchEvent(
            new Event("change", { bubbles: true })
        );

        closeLiveCamera();

    }, "image/jpeg", 0.9);

});

// Close camera
function closeLiveCamera() {

    if (cameraStream) {

        cameraStream.getTracks().forEach(track => track.stop());

        cameraStream = null;

    }

    cameraVideo.srcObject = null;

    cameraModal.style.display = "none";

}

closeCameraButton.addEventListener("click", closeLiveCamera);

cameraImage.addEventListener("change", function () {
    if (cameraImage.files.length > 0) {
        const transfer = new DataTransfer();
        transfer.items.add(cameraImage.files[0]);
        issueImage.files = transfer.files;

        issueImage.dispatchEvent(
            new Event("change", { bubbles: true })
        );
    }
});
