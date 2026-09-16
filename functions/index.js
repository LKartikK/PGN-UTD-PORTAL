import functions from "firebase-functions";
import admin from "firebase-admin";
import sgMail from "@sendgrid/mail";

admin.initializeApp();

// Initialize SendGrid with API key from environment
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

/**
 * Cloud Function: Send email notification when contact form is submitted
 * Triggers on new document creation in contact_submissions collection
 */
export const sendContactNotification = functions.firestore
  .document("contact_submissions/{docId}")
  .onCreate(async (snap, context) => {
    const data = snap.data();
    const submissionId = context.params.docId;

    console.log("New contact submission:", submissionId, data);

    // Email to admin
    const adminMsg = {
      to: "vpcommunicationpgnutd@gmail.com",
      from: "noreply@pgnutd.org", // Verified SendGrid sender email
      subject: `New Contact Form Submission - ${data.name}`,
      html: `
        <h2>New Contact Form Submission</h2>
        <p><strong>Submission ID:</strong> ${submissionId}</p>
        <p><strong>From:</strong> ${data.name}</p>
        <p><strong>Email:</strong> <a href="mailto:${data.email}">${data.email}</a></p>
        <p><strong>Date:</strong> ${data.timestamp ? new Date(data.timestamp.toDate()).toLocaleString() : "N/A"}</p>
        <hr />
        <p><strong>Message:</strong></p>
        <p>${data.message.replace(/\n/g, "<br>")}</p>
        <hr />
        <p><a href="https://console.firebase.google.com/project/pgn-utd-portal/firestore/data/contact_submissions/${submissionId}">View in Firebase Console</a></p>
      `,
      text: `
New Contact Form Submission

Submission ID: ${submissionId}
From: ${data.name}
Email: ${data.email}
Date: ${data.timestamp ? new Date(data.timestamp.toDate()).toLocaleString() : "N/A"}

Message:
${data.message}
      `,
    };

    // Email to submitter (confirmation)
    const confirmationMsg = {
      to: data.email,
      from: "noreply@pgnutd.org",
      subject: "We received your message - PGN UTD",
      html: `
        <h2>Thanks for reaching out!</h2>
        <p>Hi ${data.name},</p>
        <p>We received your message and we'll get back to you soon.</p>
        <hr />
        <p><strong>Your Message:</strong></p>
        <p>${data.message.replace(/\n/g, "<br>")}</p>
        <hr />
        <p>Best regards,<br>PGN UTD Chapter</p>
      `,
      text: `
Thanks for reaching out!

Hi ${data.name},

We received your message and we'll get back to you soon.

Your Message:
${data.message}

Best regards,
PGN UTD Chapter
      `,
    };

    try {
      // Send emails in parallel
      await Promise.all([
        sgMail.send(adminMsg),
        sgMail.send(confirmationMsg),
      ]);

      // Update document with success status
      await snap.ref.update({
        emailsSent: true,
        emailSentAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      console.log(`Emails sent successfully for submission ${submissionId}`);
      return { success: true, submissionId };
    } catch (error) {
      console.error("Error sending emails:", error);

      // Update document with error status
      await snap.ref.update({
        emailError: error.message,
        emailFailedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      throw new functions.https.HttpsError("internal", "Failed to send email notifications");
    }
  });
