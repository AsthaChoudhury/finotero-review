package com.finotero.domain.service.impl;

import com.finotero.domain.exception.BadRequestException;
import com.finotero.domain.exception.EmailSendException;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

@Service
public class EmailSender {

    private static final Logger log = LoggerFactory.getLogger(EmailSender.class);
    static final int MAX_RECIPIENTS = 10;

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String host;
    private final String from;

    public EmailSender(ObjectProvider<JavaMailSender> mailSender,
            @Value("${spring.mail.host:}") String host,
            @Value("${app.mail.from:}") String from) {
        this.mailSender = mailSender;
        this.host = host;
        this.from = from;
    }

    public boolean isConfigured() {
        return !host.isBlank() && !from.isBlank() && mailSender.getIfAvailable() != null;
    }

    public void send(String recipients, String subject, String body, String senderName, String replyTo) {
        if (!isConfigured()) {
            throw new BadRequestException("Sending email from Finotero isn't set up yet");
        }
        List<InternetAddress> to = parseRecipients(recipients);
        try {
            MimeMessage message = mailSender.getObject().createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, StandardCharsets.UTF_8.name());
            InternetAddress fromAddress = new InternetAddress(from, true);
            if (senderName != null && !senderName.isBlank()) {
                fromAddress.setPersonal(oneLine(senderName) + " via Finotero", StandardCharsets.UTF_8.name());
            }
            helper.setFrom(fromAddress);
            if (replyTo != null && !replyTo.isBlank()) {
                helper.setReplyTo(new InternetAddress(replyTo, true));
            }
            helper.setTo(to.toArray(InternetAddress[]::new));
            helper.setSubject(oneLine(subject == null || subject.isBlank() ? "(no subject)" : subject));
            helper.setText(body, false);
            mailSender.getObject().send(message);
        } catch (MailException | MessagingException | UnsupportedEncodingException e) {
            log.warn("Email to {} failed: {}", recipients, e.getMessage());
            throw new EmailSendException("The email couldn't be sent. Please try again in a moment.", e);
        }
    }

    static List<InternetAddress> parseRecipients(String recipients) {
        List<InternetAddress> out = new ArrayList<>();
        if (recipients != null) {
            for (String part : recipients.split("[,;]")) {
                String address = part.trim();
                if (address.isEmpty()) {
                    continue;
                }
                try {
                    InternetAddress parsed = new InternetAddress(address, true);
                    parsed.validate();
                    out.add(parsed);
                } catch (AddressException e) {
                    throw new BadRequestException("'" + address + "' isn't a valid email address");
                }
            }
        }
        if (out.isEmpty()) {
            throw new BadRequestException("Add an email address");
        }
        if (out.size() > MAX_RECIPIENTS) {
            throw new BadRequestException("Send to at most " + MAX_RECIPIENTS + " addresses at once");
        }
        return out;
    }

    private static String oneLine(String s) {
        return s.replaceAll("[\\r\\n]+", " ").trim();
    }
}
