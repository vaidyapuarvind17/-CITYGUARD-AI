import os
import sqlite3

DATABASE = "cityguard.db"
UPLOAD_FOLDER = "uploads"

confirm = input(
    "This will delete all complaint records and their uploaded images. "
    "Type RESET to continue: "
)

if confirm == "RESET":
    connection = sqlite3.connect(DATABASE)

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

    print("Demo reset successful!")
    print(f"Complaints deleted: {len(rows)}")
    print(f"Images deleted: {deleted_images}")
    print("Your app and database structure are safe.")

else:
    print("Reset cancelled. No data was deleted.")