from google import genai
from google.genai import types
import json
import os
from dotenv import load_dotenv
import mimetypes
load_dotenv()
from flask import Flask, render_template, request, jsonify, send_from_directory, session, redirect, url_for
from functools import wraps
from huggingface_hub import InferenceClient
from werkzeug.utils import secure_filename
import sqlite3
import os
import uuid
from datetime import datetime

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "cityguard-demo-secret-change-before-deployment")

OFFICER_USERNAME = os.getenv("OFFICER_USERNAME")
OFFICER_PASSWORD = os.getenv("OFFICER_PASSWORD")
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
def analyze_civic_image(image_path):
    try:
        with open(image_path, "rb") as image_file:
            image_data = image_file.read()

        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=[
                types.Part.from_bytes(
                    data=image_data,
                    mime_type=mimetypes.guess_type(image_path)[0] or "image/jpeg"
                ),
                """
                Analyze this civic problem image.

                Return only valid JSON with these fields:
                {
                    "issue_type": "type of civic issue",
                    "severity": "Low, Medium, or High",
                    "description": "short explanation",
                    "suggested_action": "recommended solution",
                    "department": "responsible municipal department",
                    "estimated_resolution": "estimated time"
                }

                If the image does not show a clear civic issue,
                identify it as Unclear and explain why.
                """
            ]
        )

        result = response.text.strip()
        result = result.replace("```json", "").replace("```", "")
        return json.loads(result)

    except Exception as e:
        print("AI Analysis Error:", e)
        return None

UPLOAD_FOLDER = "uploads"
PENDING_ANALYSES = {}
DATABASE = "cityguard.db"

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def connect_db():
    return sqlite3.connect(DATABASE)


def create_table():
    connection = connect_db()
    connection.execute("""
        CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id TEXT,
            image TEXT,
            location TEXT,
            latitude TEXT,
            longitude TEXT,
            issue_type TEXT,
            severity TEXT,
            status TEXT,
            created_at TEXT
        )
    """)
    connection.commit()
    connection.close()


@app.route("/")
def home():
    return render_template("index.html")
@app.route("/emergency")
def emergency():
    return render_template("emergency.html")
@app.route("/citizen-guidelines")
def citizen_guidelines():
    return render_template("citizen_guidelines.html")
# Officer login protection
def officer_login_required(view):
    @wraps(view)
    def wrapped_view(*args, **kwargs):
        if not session.get("officer_logged_in"):
            return redirect(url_for("officer_login"))

        return view(*args, **kwargs)

    return wrapped_view


# Officer Login Page
@app.route("/officer-login", methods=["GET", "POST"])
def officer_login():

    if request.method == "POST":

        username = request.form.get("username")
        password = request.form.get("password")

        if username == OFFICER_USERNAME and password == OFFICER_PASSWORD:

            session.clear()
            session["officer_logged_in"] = True

            return redirect(url_for("officer"))

        return render_template(
            "officer_login.html",
            error="Invalid username or password!"
        )

    return render_template("officer_login.html")


# Protected Officer Dashboard
@app.route("/officer")
@officer_login_required
def officer():
    return render_template("officer.html")


# Officer Logout
@app.route("/officer-logout")
def officer_logout():
    session.clear()
    return redirect(url_for("officer_login"))
@app.route("/uploads/<filename>")
def uploaded_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)


   
@app.route("/api/analyze", methods=["POST"])
def analyze_report():

    if "image" not in request.files:
        return jsonify({"error": "Please select an image."}), 400

    image = request.files["image"]

    if image.filename == "":
        return jsonify({"error": "No image selected."}), 400

    allowed = {"jpg", "jpeg", "png", "webp"}
    extension = image.filename.rsplit(".", 1)[-1].lower()

    if "." not in image.filename or extension not in allowed:
        return jsonify({"error": "Invalid image format."}), 400

    current_time = datetime.now().timestamp()

    for old_token, old_data in list(PENDING_ANALYSES.items()):
        if current_time - old_data["created_at"] > 1800:
            old_path = os.path.join(UPLOAD_FOLDER, old_data["filename"])

            if os.path.isfile(old_path):
                os.remove(old_path)

            del PENDING_ANALYSES[old_token]

    filename = "temp_" + str(uuid.uuid4()) + "." + extension
    image_path = os.path.join(UPLOAD_FOLDER, filename)

    image.save(image_path)

    try:
        analysis = analyze_civic_image(image_path)

        if not analysis:
            os.remove(image_path)
            return jsonify({"error": "AI could not analyze this image."}), 500

        analysis_token = uuid.uuid4().hex

        PENDING_ANALYSES[analysis_token] = {
            "filename": filename,
            "analysis": analysis,
            "created_at": current_time
        }

        return jsonify({
            "success": True,
            "analysis": analysis,
            "analysis_token": analysis_token
        })

    except Exception as error:
        if os.path.isfile(image_path):
            os.remove(image_path)

        return jsonify({"error": str(error)}), 500


@app.route("/api/reports", methods=["POST"])
def submit_report():

    analysis_token = request.form.get("analysis_token", "")

    pending = PENDING_ANALYSES.get(analysis_token)

    if not pending:
        return jsonify({"error": "Please analyze your image again."}), 400

    if datetime.now().timestamp() - pending["created_at"] > 1800:
        image_path = os.path.join(UPLOAD_FOLDER, pending["filename"])

        if os.path.isfile(image_path):
            os.remove(image_path)

        del PENDING_ANALYSES[analysis_token]

        return jsonify({"error": "Analysis expired. Please try again."}), 400

    filename = pending["filename"]
    analysis = pending["analysis"]

    complaint_id = "CG-" + uuid.uuid4().hex[:8].upper()

    issue_type = analysis.get("issue_type", "Unclear")
    severity = analysis.get("severity", "Pending")

    connection = connect_db()

    connection.execute("""
        INSERT INTO reports
        (complaint_id, image, location, latitude, longitude,
         issue_type, severity, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        complaint_id,
        filename,
        request.form.get("location", ""),
        request.form.get("latitude", ""),
        request.form.get("longitude", ""),
        issue_type,
        severity,
        "Submitted",
        datetime.now().strftime("%Y-%m-%d %H:%M")
    ))

    connection.commit()
    connection.close()

    del PENDING_ANALYSES[analysis_token]

    return jsonify({
        "success": True,
        "complaint_id": complaint_id,
        "message": "Report submitted successfully.",
        "analysis": analysis
    })

@app.route("/api/reports", methods=["GET"])
def get_reports():

    connection = connect_db()
    connection.row_factory = sqlite3.Row

    rows = connection.execute(
        "SELECT * FROM reports ORDER BY id DESC"
    ).fetchall()

    connection.close()

    return jsonify([dict(row) for row in rows])
@app.route("/api/reports/<int:report_id>/status", methods=["POST"])
@officer_login_required
def update_status(report_id):

    data = request.get_json(silent=True) or {}
    status = data.get("status", "")

    allowed_statuses = [
        "Submitted",
        "Under Review",
        "Assigned",
        "In Progress",
        "Resolved"
    ]

    if status not in allowed_statuses:
        return jsonify({"error": "Invalid status"}), 400

    connection = connect_db()

    cursor = connection.execute(
        "UPDATE reports SET status=? WHERE id=?",
        (status, report_id)
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        return jsonify({"error": "Report not found"}), 404

    return jsonify({"success": True, "message": "Status updated."})


@app.route("/api/stats")
def get_stats():

    connection = connect_db()

    total = connection.execute(
        "SELECT COUNT(*) FROM reports"
    ).fetchone()[0]

    high = connection.execute(
        "SELECT COUNT(*) FROM reports WHERE severity='High'"
    ).fetchone()[0]

    resolved = connection.execute(
        "SELECT COUNT(*) FROM reports WHERE status='Resolved'"
    ).fetchone()[0]

    connection.close()

    return jsonify({
        "total": total,
        "high": high,
        "resolved": resolved
    })

@app.route("/api/reset-demo", methods=["POST"])
def reset_demo_api():

    if not session.get("officer_logged_in"):
        return jsonify({"error": "Unauthorized"}), 401

    connection = connect_db()

    rows = connection.execute(
        "SELECT image FROM reports"
    ).fetchall()

    connection.execute("DELETE FROM reports")
    connection.commit()
    connection.close()

    deleted_images = 0

    for row in rows:
        filename = row[0]

        if filename:
            image_path = os.path.join(
                UPLOAD_FOLDER,
                os.path.basename(filename)
            )

            if os.path.isfile(image_path):
                os.remove(image_path)
                deleted_images += 1

    return jsonify({
        "message": "Demo data reset successfully!",
        "deleted_reports": len(rows),
        "deleted_images": deleted_images
    })
if __name__ == "__main__":
    create_table()
    app.run(debug=True)

