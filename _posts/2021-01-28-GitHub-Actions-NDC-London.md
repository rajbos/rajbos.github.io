---
layout: post
title: "GitHub Actions & Security - NDC London"
date: 2021-01-28
tags: [GitHub, GitHub Actions, Security, Securely, NDC London, NDC London 2021, NDC London Session]
description: "Find out how to secure your GitHub Actions workflows as presented at NDC London 2021, covering pipeline access, secrets, and third-party action trust."
---

Today I delivered my GitHub Actions & Security session at [NDC London](https://ndc-london.com/agenda/how-to-secure-your-github-actions-0vd4/0gnrspzjdmb) for the first time (both for the session and NDC London 😁).

NDC London was a lot of fun! The organizers really went out of their way to enable speakers to even see the attendees, welcome you into the room and guide you through things.

# Presentation
You can find the presentation on [SlideShare](https://www.slideshare.net/RobBos10/github-actions-security).

Keep note of this page, as I will start adding new blogpost discussion [security measures when using GitHub Actions](/blog/2021/02/06/GitHub-Actions) here with the learnings from this session.

![SlideShare image of the presentation](/images/2021/20210128/20210128_01_SlideShare.png)

# How to secure your GitHub Actions

When working in the real world with continuous integration / continuous deployment, you have to take care of your pipelines. - Who can push to an environment? - Who could change the connection strings to the database? - Who can create new resources in your cloud environment? - Do you trust your third party extensions? I'll go over each of these aspects of your GitHub Actions Workflows and show you what to look for and how to improve your security stance without locking every DevOps engineer out.

More info about this session can be found [here](https://sessionize.com/s/RobBos/how_to_secure_your_github_actions/36976).
