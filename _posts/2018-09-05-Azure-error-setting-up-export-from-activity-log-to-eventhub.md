---
layout: post
title: "Azure error setting up export from Activity Log to Event Hub"
date: 2018-09-05
tags: [Azure, Azure Monitor]
description: "Find out how to fix the silent error when exporting Azure Activity Log to an Event Hub by registering the missing microsoft.insights resource provider."
---

While working to [setup an export from Activity Log to an Event Hub](/blog/2019/01/21/Setting-up-Azure-Monitor-to-trigger-your-Azure-Function) I got no response on a save action. This took some time to figure out why this happened, so I thought it could be helpful for someone else.

![Neon sign in the shape of a speech bubble that says hello](/images/2018/20180905/adam-solomon-472458-unsplash.jpg)
#### Photo by [Adam Solomon on Unsplash](https://unsplash.com/photos/WHUDOzd5IYU)

## Issue when saving
When saving the export setting via this blade:  
![Azure portal blade Export activity log with a subscription, 30 regions and Export to an event hub selected](/images/2018/20180905/2018_09_05_Export_activity_log_failure_setup.png)

I got this error:  
![Azure portal notification: Create or update activity log profiles failure, without any details](/images/2018/20180905/2018_09_05_Export_activity_log_failure_setup_notification.png)

After scratching my head a little I checked the browsers console log:  
![Browser console with a 409 AuthorizationFailed error asking to register the subscription with Microsoft.Insights](/images/2018/20180905/2018_09_05_Export_activity_log_failure_setup_consolelog.png)

Well, what do you know! Apparently the resource provider `microsoft.insights` hasn't been registered yet! Would have been a nice message inside of the Portal itself, but at least now I can fix it!

## The fix using the portal
Go to your subscriptions, pick the correct one and navigate to resource providers:  
![Resource providers list of the subscription with microsoft.insights highlighted as Registered](/images/2018/20180905/2018_09_05_Export_activity_log_failure_setup_register.png)

Register the `microsoft.insights` provider and save the export option again. Problem solved!

## The fix using PowerShell
You can also fix this via PowerShell, as you can read on [Pascal Nabers](https://pascalnaber.wordpress.com/2017/05/30/fixing-the-subscription-is-not-registered-to-use-namespace-microsoft-xxx/) blog.
