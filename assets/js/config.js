export const CONFIG=Object.freeze({
  app:{name:'ACT Manager Console',actUrl:'https://WB-DT.github.io/daytona-utility/ACT.html'},
  auth:{clientId:'afe649b6-9c70-4b1a-8592-78588284c8ee',authority:'https://login.microsoftonline.com/9a7c474b-f702-4ae4-a2f9-b72a1e117401',redirectUri:'https://WB-DT.github.io/daytona-utility/',cacheLocation:'localStorage'},
  dataverse:{baseUrl:'https://org23279050.crm.dynamics.com/api/data/v9.2',scope:'https://org23279050.crm.dynamics.com/user_impersonation'},
  entities:{activity:'cr714_dt_act_fctbls',employees:'cr714_employeeinformation1s',notifications:'cr714_actnotifications',masonvilleAM:'cr714_accountmanagementdatasets',masonvilleCadence:'cr714_cadencedatasets'},
  fields:{activityId:'cr714_dt_act_fctblid',accountNumber:'cr714_accountnumber',accountName:'cr714_companyname',activityDate:'cr714_activitydate',activityType:'cr714_activitytype',action:'cr714_effectiveaction',actionMessage:'cr714_actionmessage',note:'cr714_notetext',managerNote:'cr714_managernotes',rep:'cr714_repfromnote',accountRep:'cr714_accountrep',sourceType:'cr714_sourcetype',
    amAccountNumber:'cr714_accountnum',amAccountName:'cr714_accountname',amRep:'cr714_rep',amAction:'cr714_action',amNote:'cr714_accountmanagementnotes',amImportant:'cr714_importantaccountinformation',amBilling:'cr714_billingaddress',amFollowup:'cr714_followup',amLastOrder:'cr714_lastorderdate',amEmail:'cr714_emailmost',amPhone:'cr714_primaryphone',
    cadAccountNumber:'cr714_accountnum',cadAccountName:'cr714_company',cadRep:'cr714_retentionrep',cadAction:'cr714_action',cadNote:'cr714_qbnotes'},
  notification:{keySchemaName:'cr714_actnotification_correlationid_key',threadWindowHours:24,maxUnread:20,expiryDays:30},
  features:{notifications:true,managerNotes:true,helpResponses:true,issueTracking:true},
  polling:{visibleMs:15000,hiddenMs:60000},staleDays:30
});
